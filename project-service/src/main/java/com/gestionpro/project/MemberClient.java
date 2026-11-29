package com.gestionpro.project;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.List;
import java.util.Map;

@FeignClient(name = "member-service")
public interface MemberClient {
  @GetMapping("/api/members/{userId}/projects")
  List<Map<String, Object>> projects(@PathVariable("userId") Long userId);
}
