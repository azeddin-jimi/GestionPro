package com.gestionpro.project;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.PostMapping;

import java.util.List;
import java.util.Map;

@FeignClient(name = "member-service")
public interface MemberClient {
  @GetMapping("/api/members/{userId}/projects")
  List<Map<String, Object>> projects(@PathVariable("userId") Long userId);

  @GetMapping("/api/projects/{projectId}/members")
  List<Map<String, Object>> members(@PathVariable("projectId") Long projectId);
}

@FeignClient(name = "user-service", contextId = "notificationClient")
interface NotificationClient {
  @PostMapping("/api/internal/notifications")
  void create(@RequestHeader("X-Internal-Service-Token") String serviceToken,
              @RequestBody Map<String, Object> request);
}
