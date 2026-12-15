
package com.gestionpro.project;

import feign.FeignException;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.HashSet;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {
  private static final Logger logger = LoggerFactory.getLogger(ProjectController.class);

  private final ProjectRepository repo;
  private final TaskClient tasks;
  private final UserClient users;
  private final MemberClient members;
  private final NotificationPublisher notificationPublisher;

  public ProjectController(
      ProjectRepository repo,
      TaskClient tasks,
      UserClient users,
      MemberClient members,
      NotificationPublisher notificationPublisher) {
    this.repo = repo;
    this.tasks = tasks;
    this.users = users;
    this.members = members;
    this.notificationPublisher = notificationPublisher;
  }

  private ProjectDtos.Response response(Project project, double progress) {
    return new ProjectDtos.Response(
        project.getId(),
        project.getNom(),
        project.getDescription(),
        project.getDateDebut(),
        project.getDateFin(),
        project.getStatut().name(),
        project.getOwnerId(),
        progress,
        project.getDateCreation());
  }

  @PostMapping
  public ResponseEntity<ProjectDtos.Response> create(
      @Valid @RequestBody ProjectDtos.Request request,
      @AuthenticationPrincipal Jwt jwt) {

    validateDates(request);

    if (!isAdmin(jwt) && (!isProjectLead(jwt) || !request.ownerId().equals(userId(jwt)))) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "Seul un administrateur ou un chef de projet peut créer un projet pour lui-même.");
    }

    validateOwner(request.ownerId());

    Project project = new Project();
    apply(project, request);
    project = repo.save(project);
    notificationPublisher.publish(project.getOwnerId(), "PROJECT_ASSIGNED",
      "Nouveau projet", "Le projet « " + project.getNom() + " » vous a été attribué.",
      project.getId(), "project-created-" + project.getId() + "-" + project.getOwnerId());

    return ResponseEntity.status(HttpStatus.CREATED)
        .body(response(project, 0));
  }

  @GetMapping
  public List<ProjectDtos.Response> all(
      @RequestParam(name = "statut", required = false) String statut,
      @AuthenticationPrincipal Jwt jwt) {

    Long currentUserId = userId(jwt);

    Set<Long> memberProjectIds = isAdmin(jwt)
        ? Set.of()
        : memberProjectIds(currentUserId);

    return repo.findAll().stream()
        .filter(project -> isAdmin(jwt)
            || currentUserId.equals(project.getOwnerId())
            || memberProjectIds.contains(project.getId()))
        .filter(project -> statut == null
            || project.getStatut().name().equalsIgnoreCase(statut))
        .map(project -> response(project, progress(project.getId())))
        .toList();
  }

  @GetMapping("/{id}/access")
  public Map<String, Object> access(
      @PathVariable("id") Long id,
      @AuthenticationPrincipal Jwt jwt) {

    Project project = findProject(id);
    requireProjectAccess(project, jwt);

    if (project.getOwnerId() == null) {
      return Map.of("id", project.getId());
    }

    return Map.of(
        "id", project.getId(),
        "ownerId", project.getOwnerId());
  }

  @GetMapping("/{id}")
  public ProjectDtos.Response get(
      @PathVariable("id") Long id,
      @AuthenticationPrincipal Jwt jwt) {

    Project project = findProject(id);
    requireProjectAccess(project, jwt);

    return response(project, progress(project.getId()));
  }

  @PutMapping("/{id}")
  public ProjectDtos.Response update(
      @PathVariable("id") Long id,
      @Valid @RequestBody ProjectDtos.Request request,
      @AuthenticationPrincipal Jwt jwt) {

    validateDates(request);

    Project project = findProject(id);
    requireProjectManagement(project, jwt);
    Long previousOwnerId = project.getOwnerId();

    if (!isAdmin(jwt) && !request.ownerId().equals(project.getOwnerId())) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "Seul un administrateur peut transférer le projet.");
    }

    validateOwner(request.ownerId());

    double currentProgress = progress(id);

    apply(project, request);

    Project updated = repo.save(project);
    notifyProjectUpdate(updated, previousOwnerId, userId(jwt));
    return response(updated, currentProgress);
  }

  @DeleteMapping("/{id}")
  public ResponseEntity<Void> delete(
      @PathVariable("id") Long id,
      @AuthenticationPrincipal Jwt jwt) {

    Project project = findProject(id);
    requireProjectManagement(project, jwt);

    project.setStatut(Project.Status.ANNULE);
    repo.save(project);

    return ResponseEntity.noContent().build();
  }

  @GetMapping("/{id}/progress")
  public Map<String, Object> progressEndpoint(
      @PathVariable("id") Long id,
      @AuthenticationPrincipal Jwt jwt) {

    Project project = findProject(id);
    requireProjectAccess(project, jwt);

    return Map.of(
        "projectId", id,
        "progress", progress(id));
  }

  @GetMapping("/{id}/statistics")
  public ProjectDtos.Statistics statistics(
      @PathVariable("id") Long id,
      @AuthenticationPrincipal Jwt jwt) {

    Project project = findProject(id);
    requireProjectAccess(project, jwt);

    try {
      return tasks.statistics(id);
    } catch (FeignException exception) {
      throw downstreamFailure(
          exception,
          "Le service des tâches n'a pas pu fournir les statistiques.");
    }
  }

  private void apply(Project project, ProjectDtos.Request request) {

    project.setNom(request.nom().trim());
    project.setDescription(request.description());
    project.setDateDebut(request.dateDebut());
    project.setDateFin(request.dateFin());
    project.setOwnerId(request.ownerId());

    try {
      project.setStatut(Project.Status.valueOf(request.statut()));
    } catch (IllegalArgumentException exception) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "Statut de projet invalide.");
    }
  }

  private void validateDates(ProjectDtos.Request request) {
    if (request.dateFin().isBefore(request.dateDebut())) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "La date de fin précède la date de début.");
    }
  }

  private void notifyProjectUpdate(Project project, Long previousOwnerId, Long actorId) {
      Set<Long> recipients = new HashSet<>();
      if (project.getOwnerId() != null) recipients.add(project.getOwnerId());
      try {
        for (Map<String, Object> member : members.members(project.getId())) {
          Object userId = member.get("userId");
          if (userId instanceof Number number) recipients.add(number.longValue());
        }
      } catch (FeignException exception) {
        logger.warn("Could not load project members for update notifications (project {}, status {}).",
          project.getId(), exception.status());
      }

      if (!java.util.Objects.equals(previousOwnerId, project.getOwnerId())) {
        notificationPublisher.publish(project.getOwnerId(), "PROJECT_ASSIGNED",
          "Nouveau projet", "Le projet « " + project.getNom() + " » vous a été attribué.",
          project.getId(), null);
      }
      for (Long recipientId : recipients) {
        if (!recipientId.equals(actorId)) {
          notificationPublisher.publish(recipientId, "PROJECT_UPDATED",
            "Projet mis à jour", "Les informations du projet « " + project.getNom() + " » ont changé.",
            project.getId(), null);
        }
      }
    }

  private void validateOwner(Long ownerId) {
    try {
      users.get(ownerId);
    } catch (FeignException exception) {
      throw downstreamFailure(
          exception,
          "Le responsable de projet est introuvable ou inaccessible.");
    }
  }

  private Project findProject(Long id) {
    return repo.findById(id)
        .orElseThrow(() -> new ResponseStatusException(
            HttpStatus.NOT_FOUND,
            "Projet introuvable."));
  }

  private Set<Long> memberProjectIds(Long userId) {
    try {
      return members.projects(userId).stream()
          .map(member -> {
            if (member == null) {
              throw new ResponseStatusException(
                  HttpStatus.BAD_GATEWAY,
                  "Réponse du service des membres invalide.");
            }

            Object projectId = member.get("projectId");

            if (projectId instanceof Number number) {
              return number;
            }

            throw new ResponseStatusException(
                HttpStatus.BAD_GATEWAY,
                "Réponse du service des membres invalide.");
          })
          .map(Number::longValue)
          .collect(Collectors.toSet());

    } catch (FeignException exception) {
      throw downstreamFailure(
          exception,
          "Le service des membres n'a pas pu vérifier l'accès.");
    }
  }

  private void requireProjectAccess(Project project, Jwt jwt) {

    if (isAdmin(jwt)
        || userId(jwt).equals(project.getOwnerId())) {
      return;
    }

    if (!memberProjectIds(userId(jwt)).contains(project.getId())) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "Vous n'êtes pas membre de ce projet.");
    }
  }

  private void requireProjectManagement(Project project, Jwt jwt) {

    if (!isAdmin(jwt)
        && !userId(jwt).equals(project.getOwnerId())
        && !isResponsibleMember(project.getId(), userId(jwt))) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "Seul le responsable du projet peut le modifier.");
    }
  }

  private double progress(Long projectId) {
    try {
      return tasks.statistics(projectId).progress();
    } catch (FeignException exception) {
      throw downstreamFailure(
          exception,
          "Le service des tâches n'a pas pu calculer la progression.");
    }
  }

  private ResponseStatusException downstreamFailure(
      FeignException exception,
      String message) {

    HttpStatus status = switch (exception.status()) {
      case 401 -> HttpStatus.UNAUTHORIZED;
      case 403 -> HttpStatus.FORBIDDEN;
      case 404 -> HttpStatus.NOT_FOUND;
      case 503 -> HttpStatus.SERVICE_UNAVAILABLE;
      default -> HttpStatus.BAD_GATEWAY;
    };

    return new ResponseStatusException(status, message, exception);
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
        // A token without a numeric user ID cannot access project resources.
      }
    }

    throw new ResponseStatusException(
        HttpStatus.UNAUTHORIZED,
        "Identifiant utilisateur absent du jeton.");
  }

  private boolean isAdmin(Jwt jwt) {
    return "ADMIN".equals(jwt.getClaimAsString("role"));
  }

  private boolean isProjectLead(Jwt jwt) {
    String role = jwt.getClaimAsString("role");
    return "ADMIN".equals(role) || "CHEF_PROJET".equals(role);
  }

  private boolean isResponsibleMember(Long projectId, Long memberUserId) {
    try {
      return members.projects(memberUserId).stream()
          .filter(membership -> membership != null
              && membership.get("projectId") instanceof Number number
              && number.longValue() == projectId)
          .anyMatch(membership -> "RESPONSABLE".equals(membership.get("roleProjet")));
    } catch (FeignException exception) {
      throw downstreamFailure(exception, "Le service des membres n'a pas pu vérifier le rôle du projet.");
    }
  }
}
