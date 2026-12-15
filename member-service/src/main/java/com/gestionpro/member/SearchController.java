package com.gestionpro.member;

import feign.FeignException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@RestController
public class SearchController {
  private static final int RESULTS_PER_CATEGORY = 8;
  private final ProjectClient projects;
  private final TaskClient tasks;
  private final UserClient users;
  private final MemberRepository memberships;
  private final String serviceToken;

  public SearchController(ProjectClient projects, TaskClient tasks, UserClient users,
      MemberRepository memberships,
      @Value("${gestionpro.internal-service-token:}") String serviceToken) {
    this.projects = projects;
    this.tasks = tasks;
    this.users = users;
    this.memberships = memberships;
    this.serviceToken = serviceToken;
  }

  @GetMapping("/api/search")
  public SearchResponse search(@RequestParam("q") String query, @AuthenticationPrincipal Jwt jwt) {
    String normalizedQuery = normalize(query == null ? "" : query.trim());
    if (normalizedQuery.length() < 2 || query.length() > 100) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Saisissez entre 2 et 100 caractères.");
    }

    List<Map<String, Object>> visibleProjects;
    List<Map<String, Object>> visibleTasks;
    try {
      visibleProjects = projects.all();
      visibleTasks = tasks.all();
    } catch (FeignException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Les résultats de recherche sont indisponibles.", exception);
    }

    boolean admin = "ADMIN".equals(jwt.getClaimAsString("role"));
    Long currentUserId = userId(jwt);
    Map<Long, Map<String, Object>> projectsById = new HashMap<>();
    Set<Long> allowedUserIds = new HashSet<>();
    allowedUserIds.add(currentUserId);
    Map<Long, List<ProjectMember>> projectMemberships = new HashMap<>();
    for (Map<String, Object> project : visibleProjects) {
      Long projectId = number(project.get("id"));
      if (projectId == null) continue;
      projectsById.put(projectId, project);
      Long ownerId = number(project.get("ownerId"));
      if (ownerId != null) allowedUserIds.add(ownerId);
      List<ProjectMember> members = memberships.findByProjectId(projectId);
      projectMemberships.put(projectId, members);
      members.stream().map(ProjectMember::getUserId).forEach(allowedUserIds::add);
    }

    List<Map<String, Object>> visibleUsers = loadUsers(admin, allowedUserIds);
    Map<Long, Map<String, Object>> usersById = new HashMap<>();
    visibleUsers.forEach(user -> {
      Long id = number(user.get("id"));
      if (id != null) usersById.put(id, user);
    });

    List<SearchItem> userResults = new ArrayList<>();
    for (Map<String, Object> user : visibleUsers) {
      if (!userMatches(user, normalizedQuery)) continue;
      Long id = number(user.get("id"));
      if (id == null) continue;
      Long projectId = firstProjectForUser(id, projectMemberships, projectsById);
      String name = displayName(user);
      userResults.add(new SearchItem(id, name, string(user.get("email")), "Utilisateur",
        admin ? "/admin/users?search=" + encode(name) : teamHref(name, projectId), projectId, null));
    }

    List<SearchItem> projectResults = new ArrayList<>();
    for (Map<String, Object> project : visibleProjects) {
      String name = string(project.get("nom"));
      if (!matches(normalizedQuery, name, string(project.get("description")))) continue;
      Long id = number(project.get("id"));
      if (id != null) projectResults.add(new SearchItem(id, name,
        string(project.get("description")), "Projet", "/projects/" + id, id,
        string(project.get("statut"))));
    }

    List<SearchItem> taskResults = new ArrayList<>();
    for (Map<String, Object> task : visibleTasks) {
      String title = string(task.get("titre"));
      if (!matches(normalizedQuery, title, string(task.get("description")))) continue;
      Long id = number(task.get("id"));
      Long projectId = number(task.get("projectId"));
      if (id == null) continue;
      taskResults.add(new SearchItem(id, title, "Tâche", "Tâche",
        "/tasks?search=" + encode(title), projectId, string(task.get("status"))));
    }

    List<SearchItem> memberResults = new ArrayList<>();
    for (Map.Entry<Long, List<ProjectMember>> entry : projectMemberships.entrySet()) {
      Map<String, Object> project = projectsById.get(entry.getKey());
      for (ProjectMember membership : entry.getValue()) {
        Map<String, Object> user = usersById.get(membership.getUserId());
        if (user == null || !userMatches(user, normalizedQuery)) continue;
        String name = displayName(user);
        memberResults.add(new SearchItem(membership.getUserId(), name,
          "Membre de " + string(project.get("nom")), "Membre",
          teamHref(name, entry.getKey()), entry.getKey(), membership.getRoleProjet().name()));
      }
    }

    return new SearchResponse(limit(userResults), limit(projectResults), limit(taskResults), limit(memberResults));
  }

  private List<Map<String, Object>> loadUsers(boolean admin, Set<Long> allowedUserIds) {
    try {
      if (admin) return users.all();
      if (serviceToken.isBlank()) {
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
          "La recherche des membres n'est pas configurée.");
      }
      List<Long> ids = allowedUserIds.stream().sorted().toList();
      List<Map<String, Object>> result = new ArrayList<>();
      for (int start = 0; start < ids.size(); start += 400) {
        List<Long> batch = ids.subList(start, Math.min(start + 400, ids.size()));
        result.addAll(users.lookup(serviceToken, Map.of("userIds", batch)));
      }
      return result;
    } catch (FeignException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Le service utilisateur n'a pas répondu.", exception);
    }
  }

  private Long firstProjectForUser(Long userId, Map<Long, List<ProjectMember>> membershipsByProject,
      Map<Long, Map<String, Object>> projectData) {
    for (Map.Entry<Long, List<ProjectMember>> entry : membershipsByProject.entrySet()) {
      if (entry.getValue().stream().anyMatch(member -> member.getUserId().equals(userId))) return entry.getKey();
    }
    return projectData.entrySet().stream()
      .filter(entry -> userId.equals(number(entry.getValue().get("ownerId"))))
      .map(Map.Entry::getKey).findFirst().orElse(null);
  }

  private String teamHref(String search, Long projectId) {
    String href = "/team?search=" + encode(search);
    return projectId == null ? href : href + "&projectId=" + projectId;
  }

  private boolean userMatches(Map<String, Object> user, String query) {
    return matches(query, string(user.get("prenom")), string(user.get("nom")), string(user.get("email")));
  }

  private boolean matches(String query, String... values) {
    for (String value : values) {
      if (normalize(value).contains(query)) return true;
    }
    return false;
  }

  private String displayName(Map<String, Object> user) {
    return (string(user.get("prenom")) + " " + string(user.get("nom"))).trim();
  }

  private String normalize(String value) {
    return Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFD)
      .replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
  }

  private String encode(String value) {
    return java.net.URLEncoder.encode(value, java.nio.charset.StandardCharsets.UTF_8);
  }

  private List<SearchItem> limit(List<SearchItem> items) {
    return items.stream().limit(RESULTS_PER_CATEGORY).toList();
  }

  private String string(Object value) {
    return value == null ? "" : value.toString();
  }

  private Long number(Object value) {
    return value instanceof Number number ? number.longValue() : null;
  }

  private Long userId(Jwt jwt) {
    Object id = jwt.getClaim("uid");
    if (id instanceof Number number) return number.longValue();
    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiant utilisateur absent du jeton.");
  }

  public record SearchItem(Long id, String title, String subtitle, String category,
      String href, Long projectId, String extra) {}
  public record SearchResponse(List<SearchItem> users, List<SearchItem> projects,
      List<SearchItem> tasks, List<SearchItem> members) {}
}
