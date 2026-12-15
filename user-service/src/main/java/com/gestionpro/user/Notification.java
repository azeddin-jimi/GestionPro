package com.gestionpro.user;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "notifications", indexes = {
  @Index(name = "ix_notifications_recipient_created", columnList = "recipient_id,created_at"),
  @Index(name = "uk_notifications_event_key", columnList = "event_key", unique = true)
})
public class Notification {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "recipient_id", nullable = false)
  private Long recipientId;

  @Column(nullable = false, length = 32)
  @Enumerated(EnumType.STRING)
  private Type type;

  @Column(nullable = false, length = 180)
  private String title;

  @Column(nullable = false, length = 1200)
  private String description;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt = LocalDateTime.now();

  @Column(name = "read_at")
  private LocalDateTime readAt;

  @Column(name = "project_id")
  private Long projectId;

  @Column(name = "task_id")
  private Long taskId;

  @Column(length = 300)
  private String link;

  @Column(name = "event_key", length = 180, unique = true)
  private String eventKey;

  public enum Type {
    USER_ADDED, PROJECT_ASSIGNED, TASK_ASSIGNED, TASK_UPDATED,
    DEADLINE_APPROACHING, TASK_OVERDUE, PROJECT_UPDATED,
    ACCOUNT_ROLE_UPDATED, ACCOUNT_STATUS_UPDATED, COMMENT
  }

  public Long getId() { return id; }
  public Long getRecipientId() { return recipientId; }
  public void setRecipientId(Long recipientId) { this.recipientId = recipientId; }
  public Type getType() { return type; }
  public void setType(Type type) { this.type = type; }
  public String getTitle() { return title; }
  public void setTitle(String title) { this.title = title; }
  public String getDescription() { return description; }
  public void setDescription(String description) { this.description = description; }
  public LocalDateTime getCreatedAt() { return createdAt; }
  public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
  public LocalDateTime getReadAt() { return readAt; }
  public void setReadAt(LocalDateTime readAt) { this.readAt = readAt; }
  public Long getProjectId() { return projectId; }
  public void setProjectId(Long projectId) { this.projectId = projectId; }
  public Long getTaskId() { return taskId; }
  public void setTaskId(Long taskId) { this.taskId = taskId; }
  public String getLink() { return link; }
  public void setLink(String link) { this.link = link; }
  public String getEventKey() { return eventKey; }
  public void setEventKey(String eventKey) { this.eventKey = eventKey; }
}
