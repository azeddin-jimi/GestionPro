package com.gestionpro.member;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import feign.RequestInterceptor;

@FeignClient(name="user-service")
interface UserClient {
  @GetMapping("/api/users/{id}/exists")
  void verifyExists(@PathVariable("id") Long id);

  @GetMapping("/api/users")
  java.util.List<java.util.Map<String, Object>> all();

  @PostMapping("/api/internal/users/lookup")
  java.util.List<java.util.Map<String, Object>> lookup(
      @RequestHeader("X-Internal-Service-Token") String serviceToken,
      @RequestBody java.util.Map<String, Object> request);
}

@FeignClient(name="project-service")
interface ProjectClient {
  @GetMapping("/api/projects/{id}/access")
  java.util.Map<String, Object> get(@PathVariable("id") Long id);

  @GetMapping("/api/projects")
  java.util.List<java.util.Map<String, Object>> all();
}

@FeignClient(name="task-service")
interface TaskClient {
  @GetMapping("/api/tasks")
  java.util.List<java.util.Map<String, Object>> all();

  @GetMapping("/api/tasks/assigned/{userId}")
  java.util.List<Object> assigned(@PathVariable("userId") Long userId);
}

@FeignClient(name="user-service", contextId="notificationClient")
interface NotificationClient {
  @PostMapping("/api/internal/notifications")
  void create(@RequestHeader("X-Internal-Service-Token") String serviceToken,
              @RequestBody java.util.Map<String, Object> request);
}

@Configuration
class FeignAuthConfiguration {
  @Bean
  RequestInterceptor authorizationForwarder() {
    return template -> {
      if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
        String authorization = attributes.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
        if (authorization != null && !authorization.isBlank()) {
          template.header(HttpHeaders.AUTHORIZATION, authorization);
        }
      }
    };
  }
}
