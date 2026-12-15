package com.gestionpro.task;

import java.util.Locale;

final class TaskValues {
  private TaskValues() {}

  static Task.Priorite priority(String value) {
    return switch (value.trim().toUpperCase(Locale.ROOT)) {
      case "LOW", "BASSE" -> Task.Priorite.BASSE;
      case "MEDIUM", "MOYENNE" -> Task.Priorite.MOYENNE;
      case "HIGH", "HAUTE" -> Task.Priorite.HAUTE;
      case "URGENT", "CRITIQUE" -> Task.Priorite.CRITIQUE;
      default -> throw new IllegalArgumentException("Priorité invalide");
    };
  }

  static Task.Statut status(String value) {
    return switch (value.trim().toUpperCase(Locale.ROOT)) {
      case "TODO", "A_FAIRE" -> Task.Statut.A_FAIRE;
      case "IN_PROGRESS", "EN_COURS" -> Task.Statut.EN_COURS;
      case "IN_REVIEW", "EN_REVISION" -> Task.Statut.EN_REVISION;
      case "DONE", "TERMINEE" -> Task.Statut.TERMINEE;
      case "BLOCKED", "BLOQUEE" -> Task.Statut.BLOQUEE;
      default -> throw new IllegalArgumentException("Statut invalide");
    };
  }

  static String priority(Task.Priorite priority) {
    return switch (priority) {
      case BASSE -> "LOW";
      case MOYENNE -> "MEDIUM";
      case HAUTE -> "HIGH";
      case CRITIQUE -> "URGENT";
    };
  }

  static String status(Task.Statut status) {
    return switch (status) {
      case A_FAIRE -> "TODO";
      case EN_COURS -> "IN_PROGRESS";
      case EN_REVISION -> "IN_REVIEW";
      case TERMINEE -> "DONE";
      case BLOQUEE -> "BLOCKED";
    };
  }

  static void normalizeProgress(Task task, Integer requestedProgress) {
    int progress = requestedProgress == null ? 0 : requestedProgress;
    if (task.getStatut() == Task.Statut.TERMINEE || progress == 100) {
      task.setStatut(Task.Statut.TERMINEE);
      progress = 100;
    }
    task.setPourcentageAvancement(progress);
  }
}
