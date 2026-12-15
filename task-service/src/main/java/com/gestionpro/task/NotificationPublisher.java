package com.gestionpro.task;

import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.util.HashMap;
import java.util.Map;

@Component
public class NotificationPublisher {
  private static final Logger logger = LoggerFactory.getLogger(NotificationPublisher.class);
  private final NotificationClient client;
  private final String serviceToken;

  public NotificationPublisher(NotificationClient client,
      @Value("${gestionpro.internal-service-token:}") String serviceToken) {
    this.client = client;
    this.serviceToken = serviceToken;
  }

  public void publish(Long recipientId, String type, String title, String description,
      Long projectId, Long taskId, String eventKey) {
    if (recipientId == null) return;
    Map<String, Object> request = new HashMap<>();
    request.put("recipientId", recipientId);
    request.put("type", type);
    request.put("title", title);
    request.put("description", description);
    request.put("projectId", projectId);
    request.put("taskId", taskId);
    request.put("link", projectId == null ? null : "/projects/" + projectId);
    request.put("eventKey", eventKey);
    try {
      client.create(serviceToken, request);
    } catch (FeignException exception) {
      logger.error("Could not persist task notification for recipient {} (status {}).",
        recipientId, exception.status());
    }
  }
}
