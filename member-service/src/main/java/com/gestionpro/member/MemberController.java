package com.gestionpro.member;

import feign.FeignException;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
public class MemberController {
  private final MemberRepository repo;
  private final UserClient users;
  private final ProjectClient projects;
  private final TaskClient tasks;
  private final NotificationPublisher notificationPublisher;

  public MemberController(MemberRepository repo, UserClient users, ProjectClient projects,
                          TaskClient tasks, NotificationPublisher notificationPublisher) {
    this.repo = repo;
    this.users = users;
    this.projects = projects;
    this.tasks = tasks;
    this.notificationPublisher = notificationPublisher;
  }

  private MemberDtos.Response response(ProjectMember member) {
    return new MemberDtos.Response(member.getId(), member.getProjectId(), member.getUserId(),
      member.getRoleProjet().name(), member.getDateAjout());
  }

  @PostMapping("/api/projects/{projectId}/members")
  public ResponseEntity<MemberDtos.Response> add(@PathVariable("projectId") Long projectId,
                                                  @Valid @RequestBody MemberDtos.Request request,
                                                  @AuthenticationPrincipal Jwt jwt) {
    Map<String, Object> project = projectAccess(projectId);
    requireProjectManager(project, jwt);
    verifyUser(request.userId());
    if (repo.existsByProjectIdAndUserId(projectId, request.userId())) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Membre déjà ajouté.");
    }

    ProjectMember member = new ProjectMember();
    member.setProjectId(projectId);
    member.setUserId(request.userId());
    try {
      member.setRoleProjet(ProjectMember.RoleProjet.valueOf(request.roleProjet()));
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle de projet invalide.");
    }
    ProjectMember saved = repo.save(member);
    notificationPublisher.publish(saved.getUserId(), "USER_ADDED", "Ajout à un projet",
      "Vous avez été ajouté au projet " + projectId + ".",
      projectId, "member-added-" + projectId + "-" + saved.getUserId() + "-" + saved.getDateAjout());
    return ResponseEntity.status(HttpStatus.CREATED).body(response(saved));
  }

  @PutMapping("/api/projects/{projectId}/members/{userId}")
  public MemberDtos.Response updateRole(@PathVariable("projectId") Long projectId,
                                       @PathVariable("userId") Long userId,
                                       @Valid @RequestBody MemberDtos.UpdateRequest request,
                                       @AuthenticationPrincipal Jwt jwt) {
    Map<String, Object> project = projectAccess(projectId);
    requireProjectManager(project, jwt);
    ProjectMember member = repo.findByProjectIdAndUserId(projectId, userId)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Membre introuvable."));
    try {
      member.setRoleProjet(ProjectMember.RoleProjet.valueOf(request.roleProjet()));
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle de projet invalide.");
    }
    ProjectMember updated = repo.save(member);
    notificationPublisher.publish(updated.getUserId(), "PROJECT_UPDATED", "Rôle de projet modifié",
      "Votre rôle dans le projet " + projectId + " a été mis à jour.",
      projectId, null);
    return response(updated);
  }

  @GetMapping("/api/projects/{projectId}/members")
  public List<MemberDtos.Response> list(@PathVariable("projectId") Long projectId, @AuthenticationPrincipal Jwt jwt) {
    projectAccess(projectId);
    return repo.findByProjectId(projectId).stream().map(this::response).toList();
  }

  @DeleteMapping("/api/projects/{projectId}/members/{userId}")
  public ResponseEntity<Void> remove(@PathVariable("projectId") Long projectId, @PathVariable("userId") Long userId,
                                     @AuthenticationPrincipal Jwt jwt) {
    Map<String, Object> project = projectAccess(projectId);
    requireProjectManager(project, jwt);
    ProjectMember member = repo.findByProjectIdAndUserId(projectId, userId)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Membre introuvable."));
    repo.delete(member);
    notificationPublisher.publish(userId, "PROJECT_UPDATED", "Retrait d'un projet",
      "Votre accès au projet " + projectId + " a été retiré.",
      projectId, null);
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/api/members/{userId}/projects")
  public List<MemberDtos.Response> projects(@PathVariable("userId") Long userId, @AuthenticationPrincipal Jwt jwt) {
    List<ProjectMember> memberships = repo.findByUserId(userId);
    if (userId.equals(userId(jwt)) || isAdmin(jwt)) {
      return memberships.stream().map(this::response).toList();
    }

    Map<Long, Boolean> manageableProjects = manageableProjectsFor(memberships, jwt);
    if (manageableProjects.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez consulter que vos projets.");
    }
    return memberships.stream()
      .filter(member -> manageableProjects.containsKey(member.getProjectId()))
      .map(this::response)
      .toList();
  }

  @GetMapping("/api/members/{userId}/workload")
  public MemberDtos.Workload workload(@PathVariable("userId") Long userId, @AuthenticationPrincipal Jwt jwt) {
    List<ProjectMember> memberships = repo.findByUserId(userId);
    if (!userId.equals(userId(jwt)) && !isAdmin(jwt)) {
      Map<Long, Boolean> manageableProjects = manageableProjectsFor(memberships, jwt);
      if (manageableProjects.isEmpty()) {
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez consulter que la charge de travail des membres de vos projets.");
      }
      memberships = memberships.stream()
        .filter(member -> manageableProjects.containsKey(member.getProjectId()))
        .toList();
    }
    List<Object> assignedTasks;
    try {
      assignedTasks = tasks.assigned(userId);
    } catch (FeignException exception) {
      throw downstreamFailure(exception, "Le service des tâches n'a pas répondu.");
    }
    long completedTasks = 0;
    for (Object task : assignedTasks) {
      if (!(task instanceof Map<?, ?> taskData)) {
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse de tâche invalide.");
      }
      Object status = taskData.containsKey("status") ? taskData.get("status") : taskData.get("statut");
      if ("DONE".equals(status) || "TERMINEE".equals(status)) {
        completedTasks++;
      }
    }
    return new MemberDtos.Workload(userId, memberships.size(), assignedTasks.size(), completedTasks);
  }

  @GetMapping("/api/members/statistics")
  public MemberDtos.Statistics statistics(@AuthenticationPrincipal Jwt jwt) {
    if (!isAdmin(jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN,
        "Accès réservé aux administrateurs.");
    }
    return new MemberDtos.Statistics(repo.count());
  }

  @GetMapping("/api/members/statistics/user-project-counts")
  public Map<Long, Long> userProjectCounts(@AuthenticationPrincipal Jwt jwt) {
    if (!isAdmin(jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN,
        "Accès réservé aux administrateurs.");
    }
    return repo.findAll().stream().collect(java.util.stream.Collectors.groupingBy(
      ProjectMember::getUserId, java.util.stream.Collectors.counting()));
  }

  private Map<Long, Boolean> manageableProjectsFor(List<ProjectMember> targetMemberships, Jwt jwt) {
    Long requesterId = userId(jwt);
    Map<Long, Boolean> manageable = new java.util.HashMap<>();
    for (ProjectMember targetMembership : targetMemberships) {
      ProjectMember requesterMembership = repo.findByProjectIdAndUserId(
          targetMembership.getProjectId(), requesterId).orElse(null);
      if (requesterMembership != null
          && requesterMembership.getRoleProjet() == ProjectMember.RoleProjet.RESPONSABLE) {
        manageable.put(targetMembership.getProjectId(), true);
        continue;
      }

      try {
        Map<String, Object> project = projects.get(targetMembership.getProjectId());
        Object ownerId = project.get("ownerId");
        if (ownerId instanceof Number owner && owner.longValue() == requesterId) {
          manageable.put(targetMembership.getProjectId(), true);
        }
      } catch (FeignException exception) {
        if (exception.status() != 403 && exception.status() != 404) {
          throw downstreamFailure(exception, "Le service des projets n'a pas répondu.");
        }
      }
    }
    return manageable;
  }

  private Map<String, Object> projectAccess(Long projectId) {
    try {
      return projects.get(projectId);
    } catch (FeignException exception) {
      throw downstreamFailure(exception, "Projet introuvable ou inaccessible.");
    }
  }

  private void verifyUser(Long userId) {
    try {
      users.verifyExists(userId);
    } catch (FeignException exception) {
      throw downstreamFailure(exception, "Utilisateur introuvable ou inaccessible.");
    }
  }

  private void requireProjectManager(Map<String, Object> project, Jwt jwt) {
    Object ownerId = project.get("ownerId");
    boolean owner = ownerId instanceof Number number && number.longValue() == userId(jwt);
    boolean responsible = repo.findByProjectIdAndUserId(
        projectId(project), userId(jwt))
      .map(member -> member.getRoleProjet() == ProjectMember.RoleProjet.RESPONSABLE)
      .orElse(false);
    if (!owner && !responsible && !isAdmin(jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le responsable du projet peut gérer ses membres.");
    }
  }

  private Long projectId(Map<String, Object> project) {
    Object id = project.get("id");
    if (id instanceof Number number) {
      return number.longValue();
    }
    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse de projet invalide.");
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
        // A token without a numeric user ID cannot access member resources.
      }
    }
    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiant utilisateur absent du jeton.");
  }

  private boolean isAdmin(Jwt jwt) {
    return "ADMIN".equals(jwt.getClaimAsString("role"));
  }

  private ResponseStatusException downstreamFailure(FeignException exception, String message) {
    HttpStatus status = switch (exception.status()) {
      case 401 -> HttpStatus.UNAUTHORIZED;
      case 403 -> HttpStatus.FORBIDDEN;
      case 404 -> HttpStatus.NOT_FOUND;
      case 503 -> HttpStatus.SERVICE_UNAVAILABLE;
      default -> HttpStatus.BAD_GATEWAY;
    };
    return new ResponseStatusException(status, message, exception);
  }
}
