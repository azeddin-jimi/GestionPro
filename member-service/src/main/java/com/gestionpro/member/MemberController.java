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

  public MemberController(MemberRepository repo, UserClient users, ProjectClient projects, TaskClient tasks) {
    this.repo = repo;
    this.users = users;
    this.projects = projects;
    this.tasks = tasks;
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
    return ResponseEntity.status(HttpStatus.CREATED).body(response(repo.save(member)));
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
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/api/members/{userId}/projects")
  public List<MemberDtos.Response> projects(@PathVariable("userId") Long userId, @AuthenticationPrincipal Jwt jwt) {
    if (!userId.equals(userId(jwt)) && !isProjectManager(jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez consulter que vos projets.");
    }
    return repo.findByUserId(userId).stream().map(this::response).toList();
  }

  @GetMapping("/api/members/{userId}/workload")
  public MemberDtos.Workload workload(@PathVariable("userId") Long userId, @AuthenticationPrincipal Jwt jwt) {
    if (!userId.equals(userId(jwt)) && !isProjectManager(jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez consulter que votre charge de travail.");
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
    return new MemberDtos.Workload(userId, repo.findByUserId(userId).size(), assignedTasks.size(), completedTasks);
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
    if (!owner && !isProjectManager(jwt)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le responsable du projet peut gérer ses membres.");
    }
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

  private boolean isProjectManager(Jwt jwt) {
    String role = jwt.getClaimAsString("role");
    return "ADMIN".equals(role) || "CHEF_PROJET".equals(role);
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
