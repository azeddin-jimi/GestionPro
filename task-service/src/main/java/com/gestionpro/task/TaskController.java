package com.gestionpro.task;

import feign.FeignException;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/tasks")
public class TaskController {
  private final TaskRepository repo;
  private final ProjectClient projects;
  private final ProjectMemberClient members;
  private final UserClient users;
  private final NotificationPublisher notificationPublisher;

  public TaskController(TaskRepository repo, ProjectClient projects, ProjectMemberClient members,
                        UserClient users, NotificationPublisher notificationPublisher) {
    this.repo = repo;
    this.projects = projects;
    this.members = members;
    this.users = users;
    this.notificationPublisher = notificationPublisher;
  }

  private TaskDtos.Response response(Task task) {
    return new TaskDtos.Response(task.getId(), task.getTitre(), task.getDescription(),
      task.getPriorite().name(), task.getStatut().name(), task.getDateDebut(), task.getDateEcheance(),
      task.getPourcentageAvancement(), task.getProjectId(), task.getAssignedUserId(),
      TaskValues.priority(task.getPriorite()), TaskValues.status(task.getStatut()),
      task.getCreatedAt(), task.getUpdatedAt());
  }

  private Task apply(Task task, TaskDtos.Request request, Jwt jwt) {
    if (request.dateEcheance() != null && request.dateDebut() != null
      && request.dateEcheance().isBefore(request.dateDebut())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La date d'échéance est antérieure au début.");
    }
    Map<String, Object> project = requireProjectAccess(request.projectId());
    Long assignedUserId = request.assignedUserId() == null && task.getId() == null
      ? userId(jwt) : request.assignedUserId();
    if (assignedUserId != null && !assignedUserId.equals(userId(jwt))
      && !canManageProject(request.projectId(), project, jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez assigner une tâche qu'à vous-même.");
    }
    if (assignedUserId != null) {
      validateAssignee(request.projectId(), project, assignedUserId);
    }

    try {
      task.setPriorite(TaskValues.priority(request.priorite()));
      task.setStatut(TaskValues.status(request.statut()));
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, exception.getMessage());
    }
    task.setTitre(request.titre().trim());
    task.setDescription(request.description());
    task.setProjectId(request.projectId());
    task.setAssignedUserId(assignedUserId);
    task.setDateDebut(request.dateDebut());
    task.setDateEcheance(request.dateEcheance());
    TaskValues.normalizeProgress(task, request.pourcentageAvancement());
    task.setUpdatedAt(LocalDateTime.now());
    return task;
  }

  @PostMapping
  public ResponseEntity<TaskDtos.Response> create(@Valid @RequestBody TaskDtos.Request request,
                                                   @AuthenticationPrincipal Jwt jwt) {
    Map<String, Object> project = requireProjectAccess(request.projectId());
    requireProjectManagement(project, request.projectId(), jwt);
    Task task = repo.save(apply(new Task(), request, jwt));
    notifyAssigned(task, userId(jwt));
    return ResponseEntity.status(HttpStatus.CREATED).body(response(task));
  }

  @GetMapping
  public List<TaskDtos.Response> all(@RequestParam(name = "projectId", required = false) Long projectId,
                                     @RequestParam(name = "statut", required = false) String statut,
                                     @RequestParam(name = "priorite", required = false) String priorite,
                                     @RequestParam(name = "status", required = false) String status,
                                     @RequestParam(name = "priority", required = false) String priority) {
    String requestedStatus = status == null ? statut : status;
    String requestedPriority = priority == null ? priorite : priority;
    Task.Statut statusFilter = requestedStatus == null ? null : parseStatus(requestedStatus);
    Task.Priorite priorityFilter = requestedPriority == null ? null : parsePriority(requestedPriority);
    Set<Long> accessibleProjects = accessibleProjectIds();
    return repo.findAll().stream()
      .filter(task -> accessibleProjects.contains(task.getProjectId()))
      .filter(task -> projectId == null || task.getProjectId().equals(projectId))
      .filter(task -> statusFilter == null || task.getStatut() == statusFilter)
      .filter(task -> priorityFilter == null || task.getPriorite() == priorityFilter)
      .map(this::response)
      .toList();
  }

  @GetMapping("/{id}")
  public TaskDtos.Response get(@PathVariable("id") Long id) {
    Task task = findTask(id);
    requireProjectAccess(task.getProjectId());
    return response(task);
  }

  @PutMapping("/{id}")
  public TaskDtos.Response update(@PathVariable("id") Long id, @Valid @RequestBody TaskDtos.Request request,
                                  @AuthenticationPrincipal Jwt jwt) {
    Task task = findTask(id);
    requireProjectManagement(
      requireProjectAccess(task.getProjectId()), task.getProjectId(), jwt);
    Map<String, Object> targetProject = requireProjectAccess(request.projectId());
    requireProjectManagement(targetProject, request.projectId(), jwt);
    Task previous = new Task();
    previous.setAssignedUserId(task.getAssignedUserId());
    previous.setProjectId(task.getProjectId());
    previous.setTitre(task.getTitre());
    previous.setStatut(task.getStatut());
    previous.setDateEcheance(task.getDateEcheance());
    Task updated = repo.save(apply(task, request, jwt));
    if (!Objects.equals(previous.getAssignedUserId(), updated.getAssignedUserId())) {
      notifyAssigned(updated, userId(jwt));
    } else if (previous.getAssignedUserId() != null
        && !Objects.equals(previous.getAssignedUserId(), userId(jwt))
        && (!Objects.equals(previous.getTitre(), updated.getTitre())
          || previous.getStatut() != updated.getStatut()
          || !Objects.equals(previous.getDateEcheance(), updated.getDateEcheance()))) {
      notificationPublisher.publish(previous.getAssignedUserId(), "TASK_UPDATED", "Tâche modifiée",
        "La tâche « " + updated.getTitre() + " » a été modifiée.",
        updated.getProjectId(), updated.getId(), null);
    }
    return response(updated);
  }

  @DeleteMapping("/{id}")
  public ResponseEntity<Void> delete(@PathVariable("id") Long id, @AuthenticationPrincipal Jwt jwt) {
    Task task = findTask(id);
    requireProjectAccess(task.getProjectId());
    requireTaskManagement(task, jwt);
    repo.delete(task);
    return ResponseEntity.noContent().build();
  }

  @PatchMapping("/{id}/status")
  public TaskDtos.Response status(@PathVariable("id") Long id, @RequestBody Map<String, String> body,
                                  @AuthenticationPrincipal Jwt jwt) {
    if (body == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le statut est obligatoire.");
    }
    Task task = findTask(id);
    requireProjectAccess(task.getProjectId());
    requireAssignedTaskUpdate(task, jwt);
    String value = body.getOrDefault("status", body.get("statut"));
    if (value == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le statut est obligatoire.");
    }
    Task.Statut oldStatus = task.getStatut();
    task.setStatut(parseStatus(value));
    if (task.getStatut() == Task.Statut.TERMINEE) {
      task.setPourcentageAvancement(100);
    }
    task.setUpdatedAt(LocalDateTime.now());
    Task updated = repo.save(task);
    if (oldStatus != updated.getStatut()) notifyProjectOwner(updated, userId(jwt), "Le statut a changé.");
    return response(updated);
  }

  @PatchMapping("/{id}/progress")
  public TaskDtos.Response progress(@PathVariable("id") Long id, @RequestBody Map<String, Integer> body,
                                    @AuthenticationPrincipal Jwt jwt) {
    if (body == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Progression invalide.");
    }
    Task task = findTask(id);
    requireProjectAccess(task.getProjectId());
    requireAssignedTaskUpdate(task, jwt);
    Integer value = body.getOrDefault("progress", body.get("pourcentageAvancement"));
    if (value == null || value < 0 || value > 100) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Progression invalide.");
    }
    Integer previousProgress = task.getPourcentageAvancement();
    task.setPourcentageAvancement(value);
    if (value == 100) {
      task.setStatut(Task.Statut.TERMINEE);
    }
    task.setUpdatedAt(LocalDateTime.now());
    Task updated = repo.save(task);
    if (!Objects.equals(previousProgress, value)) notifyProjectOwner(updated, userId(jwt), "La progression a changé.");
    return response(updated);
  }

  @GetMapping("/project/{projectId}")
  public List<TaskDtos.Response> project(@PathVariable("projectId") Long projectId) {
    requireProjectAccess(projectId);
    return repo.findByProjectId(projectId).stream().map(this::response).toList();
  }

  @GetMapping("/assigned/{userId}")
  public List<TaskDtos.Response> assigned(@PathVariable("userId") Long userId, @AuthenticationPrincipal Jwt jwt) {
    boolean ownTasks = userId.equals(userId(jwt));
    if (!ownTasks && !isAdmin(jwt)) {
      Set<Long> managedProjects = accessibleProjectIds().stream()
        .filter(projectId -> canManageProject(projectId, requireProjectAccess(projectId), jwt))
        .collect(Collectors.toSet());
      return repo.findByAssignedUserId(userId).stream()
        .filter(task -> managedProjects.contains(task.getProjectId()))
        .map(this::response)
        .toList();
    }
    Set<Long> accessibleProjects = accessibleProjectIds();
    return repo.findByAssignedUserId(userId).stream()
      .filter(task -> accessibleProjects.contains(task.getProjectId()))
      .map(this::response)
      .toList();
  }

  @GetMapping("/overdue")
  public List<TaskDtos.Response> overdue() {
    LocalDate today = LocalDate.now();
    Set<Long> accessibleProjects = accessibleProjectIds();
    return repo.findAll().stream()
      .filter(task -> accessibleProjects.contains(task.getProjectId()))
      .filter(task -> task.getDateEcheance() != null && task.getDateEcheance().isBefore(today)
        && task.getStatut() != Task.Statut.TERMINEE)
      .map(this::response)
      .toList();
  }

  @GetMapping("/project/{projectId}/statistics")
  public TaskDtos.Statistics statistics(@PathVariable("projectId") Long projectId) {
    requireProjectAccess(projectId);
    List<Task> tasks = repo.findByProjectId(projectId);
    long completed = tasks.stream().filter(task -> task.getStatut() == Task.Statut.TERMINEE).count();
    double progress = tasks.isEmpty() ? 0 : completed * 100.0 / tasks.size();
    return new TaskDtos.Statistics(tasks.size(), completed, progress);
  }

  private Task findTask(Long id) {
    return repo.findById(id)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tâche introuvable."));
  }

  private void notifyAssigned(Task task, Long actorId) {
    if (task.getAssignedUserId() != null && !task.getAssignedUserId().equals(actorId)) {
      notificationPublisher.publish(task.getAssignedUserId(), "TASK_ASSIGNED", "Nouvelle tâche assignée",
        "La tâche « " + task.getTitre() + " » vous a été attribuée.",
        task.getProjectId(), task.getId(), "task-assigned-" + task.getId() + "-" + task.getAssignedUserId());
    }
  }

  private void notifyProjectOwner(Task task, Long actorId, String update) {
    Map<String, Object> project = requireProjectAccess(task.getProjectId());
    Object ownerId = project.get("ownerId");
    if (ownerId instanceof Number owner && owner.longValue() != actorId) {
      notificationPublisher.publish(owner.longValue(), "TASK_UPDATED", "Tâche mise à jour",
        "La tâche « " + task.getTitre() + " » a changé. " + update,
        task.getProjectId(), task.getId(), null);
    }
  }

  private Set<Long> accessibleProjectIds() {
    try {
      return projects.all().stream()
        .map(project -> {
          if (project == null) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse de projet invalide.");
          }
          Object id = project.get("id");
          if (id instanceof Number number) {
            return number;
          }
          throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse de projet invalide.");
        })
        .map(Number::longValue)
        .collect(Collectors.toSet());
    } catch (FeignException exception) {
      throw downstreamFailure(exception);
    }
  }

  private Map<String, Object> requireProjectAccess(Long projectId) {
    try {
      Map<String, Object> project = projects.get(projectId);
      if (project == null || !(project.get("id") instanceof Number)) {
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse de projet invalide.");
      }
      return project;
    } catch (FeignException exception) {
      throw downstreamFailure(exception);
    }
  }

  private void validateAssignee(Long projectId, Map<String, Object> project, Long assignedUserId) {
    try {
      users.verifyExists(assignedUserId);
    } catch (FeignException exception) {
      throw downstreamFailure(exception);
    }
    Object ownerId = project.get("ownerId");
    if (ownerId instanceof Number owner && owner.longValue() == assignedUserId) {
      return;
    }
    try {
      for (Map<String, Object> member : members.members(projectId)) {
        if (member == null || !(member.get("userId") instanceof Number memberUserId)) {
          throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse du service des membres invalide.");
        }
        if (memberUserId.longValue() == assignedUserId) {
          return;
        }
      }
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La personne assignée n'est pas membre du projet.");
    } catch (FeignException exception) {
      throw downstreamFailure(exception);
    }
  }

  private void requireTaskManagement(Task task, Jwt jwt) {
    Map<String, Object> project = requireProjectAccess(task.getProjectId());
    if (!canManageProject(task.getProjectId(), project, jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul l'administrateur ou le responsable du projet peut modifier ou supprimer cette tâche.");
    }
  }

  private void requireAssignedTaskUpdate(Task task, Jwt jwt) {
    Map<String, Object> project = requireProjectAccess(task.getProjectId());
    if (!canManageProject(task.getProjectId(), project, jwt)
      && (task.getAssignedUserId() == null || !task.getAssignedUserId().equals(userId(jwt)))) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos tâches assignées.");
    }
  }

  private void requireProjectManagement(Map<String, Object> project, Long projectId, Jwt jwt) {
    if (!canManageProject(projectId, project, jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul l'administrateur ou le responsable du projet peut gérer ses tâches.");
    }
  }

  private boolean canManageProject(Long projectId, Map<String, Object> project, Jwt jwt) {
    if (isAdmin(jwt)) {
      return true;
    }
    Object ownerId = project.get("ownerId");
    if (ownerId instanceof Number owner && owner.longValue() == userId(jwt)) {
      return true;
    }
    try {
      for (Map<String, Object> member : members.members(projectId)) {
        if (member == null || !(member.get("userId") instanceof Number memberUserId)) {
          throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse du service des membres invalide.");
        }
        if (memberUserId.longValue() == userId(jwt)
          && "RESPONSABLE".equals(member.get("roleProjet"))) {
          return true;
        }
      }
      return false;
    } catch (FeignException exception) {
      throw downstreamFailure(exception);
    }
  }

  private ResponseStatusException downstreamFailure(FeignException exception) {
    HttpStatus status = switch (exception.status()) {
      case 403 -> HttpStatus.FORBIDDEN;
      case 404 -> HttpStatus.NOT_FOUND;
      case 503 -> HttpStatus.SERVICE_UNAVAILABLE;
      default -> HttpStatus.BAD_GATEWAY;
    };
    return new ResponseStatusException(status, "Le service des projets n'a pas pu valider l'accès.", exception);
  }

  private Long userId(Jwt jwt) {
    Object id = jwt.getClaims().get("uid");
    if (id instanceof Number number) {
      return number.longValue();
    }
    if (id instanceof String value) {
      try {
        return Long.parseLong(value);
      } catch (NumberFormatException ignored) {
        // The token is rejected below when it lacks a valid user ID.
      }
    }
    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiant utilisateur absent du jeton.");
  }

  private boolean isAdmin(Jwt jwt) {
    return "ADMIN".equals(jwt.getClaimAsString("role"));
  }

  private Task.Statut parseStatus(String value) {
    try {
      return TaskValues.status(value);
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, exception.getMessage());
    }
  }

  private Task.Priorite parsePriority(String value) {
    try {
      return TaskValues.priority(value);
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, exception.getMessage());
    }
  }
}
