package com.gestionpro.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;

public final class NotificationDtos {
  private NotificationDtos() {}

  public record CreateRequest(
    @NotNull Long recipientId,
    @NotNull Notification.Type type,
    @NotBlank @Size(max = 180) String title,
    @NotBlank @Size(max = 1200) String description,
    Long projectId,
    Long taskId,
    @Size(max = 300) String link,
    @Size(max = 180) String eventKey) {}

  public record Response(
    Long id,
    String title,
    String description,
    Notification.Type type,
    LocalDateTime createdAt,
    boolean read,
    Long recipientId,
    Long projectId,
    Long taskId,
    String link) {
    static Response from(Notification notification) {
      return new Response(notification.getId(), notification.getTitle(), notification.getDescription(),
        notification.getType(), notification.getCreatedAt(), notification.getReadAt() != null,
        notification.getRecipientId(), notification.getProjectId(), notification.getTaskId(), notification.getLink());
    }
  }

  public record PageResponse(List<Response> content, int page, int size, long totalElements, int totalPages) {}
  public record UnreadCount(long count) {}
}
