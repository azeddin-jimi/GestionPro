package com.gestionpro.member;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import feign.RequestInterceptor;

@FeignClient(name="user-service")
interface UserClient {
  @GetMapping("/api/users/{id}/exists")
  void verifyExists(@PathVariable("id") Long id);
}

@FeignClient(name="project-service")
interface ProjectClient {
  @GetMapping("/api/projects/{id}/access")
  java.util.Map<String, Object> get(@PathVariable("id") Long id);
}

@FeignClient(name="task-service")
interface TaskClient {
  @GetMapping("/api/tasks/assigned/{userId}")
  java.util.List<Object> assigned(@PathVariable("userId") Long userId);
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
