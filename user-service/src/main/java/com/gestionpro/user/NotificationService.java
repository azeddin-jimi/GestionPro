package com.gestionpro.user;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.time.LocalDateTime;

@Service
public class NotificationService {
  private final NotificationRepository notifications;
  private final UserRepository users;

  public NotificationService(NotificationRepository notifications, UserRepository users) {
    this.notifications = notifications;
    this.users = users;
  }

  @Transactional
  public NotificationDtos.Response create(NotificationDtos.CreateRequest request) {
    if (request.eventKey() != null) {
      var existing = notifications.findByEventKey(request.eventKey());
      if (existing.isPresent()) {
        return NotificationDtos.Response.from(existing.get());
      }
    }
    if (!users.existsById(request.recipientId())) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Destinataire introuvable.");
    }
    if (request.link() != null && (!request.link().startsWith("/") || request.link().startsWith("//"))) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le lien doit rester dans GestionPro.");
    }

    Notification notification = new Notification();
    notification.setRecipientId(request.recipientId());
    notification.setType(request.type());
    notification.setTitle(request.title().trim());
    notification.setDescription(request.description().trim());
    notification.setProjectId(request.projectId());
    notification.setTaskId(request.taskId());
    notification.setLink(request.link());
    notification.setEventKey(request.eventKey());
    return NotificationDtos.Response.from(notifications.save(notification));
  }

  @Transactional(readOnly = true)
  public NotificationDtos.PageResponse list(Long recipientId, int page, int size) {
    Page<Notification> result = notifications.findByRecipientIdOrderByCreatedAtDescIdDesc(
      recipientId, PageRequest.of(page, size));
    return new NotificationDtos.PageResponse(result.getContent().stream()
      .map(NotificationDtos.Response::from).toList(), result.getNumber(), result.getSize(),
      result.getTotalElements(), result.getTotalPages());
  }

  @Transactional(readOnly = true)
  public NotificationDtos.UnreadCount unreadCount(Long recipientId) {
    return new NotificationDtos.UnreadCount(notifications.countByRecipientIdAndReadAtIsNull(recipientId));
  }

  @Transactional
  public NotificationDtos.Response markRead(Long recipientId, Long notificationId) {
    Notification notification = ownedNotification(recipientId, notificationId);
    if (notification.getReadAt() == null) {
      notification.setReadAt(LocalDateTime.now());
      notifications.save(notification);
    }
    return NotificationDtos.Response.from(notification);
  }

  @Transactional
  public int markAllRead(Long recipientId) {
    return notifications.markAllRead(recipientId, LocalDateTime.now());
  }

  @Transactional
  public void delete(Long recipientId, Long notificationId) {
    notifications.delete(ownedNotification(recipientId, notificationId));
  }

  private Notification ownedNotification(Long recipientId, Long notificationId) {
    return notifications.findByIdAndRecipientId(notificationId, recipientId)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification introuvable."));
  }
}
