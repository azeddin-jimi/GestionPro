package com.gestionpro.user;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class NotificationController {
  private final NotificationService notifications;
  private final InternalServiceToken internalServiceToken;

  public NotificationController(
      NotificationService notifications,
      InternalServiceToken internalServiceToken) {
    this.notifications = notifications;
    this.internalServiceToken = internalServiceToken;
  }

  @GetMapping("/notifications")
  public NotificationDtos.PageResponse list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    if (page < 0 || size < 1 || size > 100) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pagination invalide.");
    }
    return notifications.list(recipientId(jwt), page, size);
  }

  @GetMapping("/notifications/unread-count")
  public NotificationDtos.UnreadCount unreadCount(@AuthenticationPrincipal Jwt jwt) {
    return notifications.unreadCount(recipientId(jwt));
  }

  @PatchMapping("/notifications/{id}/read")
  public NotificationDtos.Response markRead(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
    return notifications.markRead(recipientId(jwt), id);
  }

  @PatchMapping("/notifications/read-all")
  public NotificationDtos.UnreadCount markAllRead(@AuthenticationPrincipal Jwt jwt) {
    notifications.markAllRead(recipientId(jwt));
    return notifications.unreadCount(recipientId(jwt));
  }

  @DeleteMapping("/notifications/{id}")
  public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
    notifications.delete(recipientId(jwt), id);
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/internal/notifications")
  public ResponseEntity<NotificationDtos.Response> create(
      @RequestHeader(name = "X-Internal-Service-Token", required = false) String token,
      @Valid @RequestBody NotificationDtos.CreateRequest request) {
    if (!internalServiceToken.matches(token)) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Service interne non autorisé.");
    }
    return ResponseEntity.status(HttpStatus.CREATED).body(notifications.create(request));
  }

  private Long recipientId(Jwt jwt) {
    Object claim = jwt.getClaim("uid");
    if (claim instanceof Number number) {
      return number.longValue();
    }
    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identité de notification invalide.");
  }

}
