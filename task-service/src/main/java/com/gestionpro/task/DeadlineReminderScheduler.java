package com.gestionpro.task;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.time.LocalDate;

@Component
public class DeadlineReminderScheduler {
  private final TaskRepository tasks;
  private final NotificationPublisher notifications;

  public DeadlineReminderScheduler(TaskRepository tasks, NotificationPublisher notifications) {
    this.tasks = tasks;
    this.notifications = notifications;
  }

  @Scheduled(fixedDelayString = "${gestionpro.notification-reminder-interval-ms:3600000}",
      initialDelayString = "${gestionpro.notification-reminder-initial-delay-ms:30000}")
  public void createDueDateReminders() {
    LocalDate today = LocalDate.now();
    LocalDate reminderLimit = today.plusDays(3);
    for (Task task : tasks.findAll()) {
      if (task.getAssignedUserId() == null || task.getDateEcheance() == null
          || task.getStatut() == Task.Statut.TERMINEE || task.getDateEcheance().isAfter(reminderLimit)) {
        continue;
      }
      boolean overdue = task.getDateEcheance().isBefore(today);
      String type = overdue ? "TASK_OVERDUE" : "DEADLINE_APPROACHING";
      String title = overdue ? "Tâche en retard" : "Échéance proche";
      String description = overdue
        ? "La tâche « " + task.getTitre() + " » a dépassé son échéance."
        : "La tâche « " + task.getTitre() + " » arrive à échéance le " + task.getDateEcheance() + ".";
      notifications.publish(task.getAssignedUserId(), type, title, description,
        task.getProjectId(), task.getId(),
        "task-reminder-" + task.getId() + "-" + task.getDateEcheance() + "-" + type);
    }
  }
}
