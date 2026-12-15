package com.gestionpro.user;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class NotificationServiceTest {
  private final NotificationRepository notifications = mock(NotificationRepository.class);
  private final UserRepository users = mock(UserRepository.class);
  private final NotificationService service = new NotificationService(notifications, users);

  @Test
  void cannotMarkAnotherRecipientsNotificationAsRead() {
    when(notifications.findByIdAndRecipientId(17L, 3L)).thenReturn(Optional.empty());

    ResponseStatusException exception = assertThrows(ResponseStatusException.class,
      () -> service.markRead(3L, 17L));

    assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
    verify(notifications).findByIdAndRecipientId(17L, 3L);
    verify(notifications, never()).save(any(Notification.class));
  }
}
