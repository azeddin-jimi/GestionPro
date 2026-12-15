package com.gestionpro.user;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
  Page<Notification> findByRecipientIdOrderByCreatedAtDescIdDesc(Long recipientId, Pageable pageable);
  long countByRecipientIdAndReadAtIsNull(Long recipientId);
  Optional<Notification> findByIdAndRecipientId(Long id, Long recipientId);
  Optional<Notification> findByEventKey(String eventKey);

  @Modifying
  @Query("update Notification n set n.readAt = :readAt where n.recipientId = :recipientId and n.readAt is null")
  int markAllRead(@Param("recipientId") Long recipientId, @Param("readAt") LocalDateTime readAt);
}
