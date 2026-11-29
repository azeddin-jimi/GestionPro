package com.gestionpro.project;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;
@FeignClient(name="task-service")
public interface TaskClient {
  @GetMapping("/api/tasks/project/{projectId}/statistics")
  ProjectDtos.Statistics statistics(@PathVariable("projectId") Long projectId);
}
