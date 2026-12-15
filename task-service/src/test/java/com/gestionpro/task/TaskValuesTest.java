package com.gestionpro.task;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class TaskValuesTest {
  @Test
  void acceptsEnglishAndLegacyPrioritiesWithoutChangingStoredValues() {
    assertEquals(Task.Priorite.BASSE, TaskValues.priority("LOW"));
    assertEquals(Task.Priorite.BASSE, TaskValues.priority("BASSE"));
    assertEquals(Task.Priorite.MOYENNE, TaskValues.priority("medium"));
    assertEquals(Task.Priorite.HAUTE, TaskValues.priority("HAUTE"));
    assertEquals(Task.Priorite.CRITIQUE, TaskValues.priority("URGENT"));
  }

  @Test
  void mapsEnglishAndLegacyStatusesToExistingDatabaseEnums() {
    assertEquals(Task.Statut.A_FAIRE, TaskValues.status("TODO"));
    assertEquals(Task.Statut.A_FAIRE, TaskValues.status("A_FAIRE"));
    assertEquals(Task.Statut.EN_COURS, TaskValues.status("IN_PROGRESS"));
    assertEquals(Task.Statut.EN_REVISION, TaskValues.status("IN_REVIEW"));
    assertEquals(Task.Statut.TERMINEE, TaskValues.status("DONE"));
    assertEquals(Task.Statut.BLOQUEE, TaskValues.status("BLOCKED"));
    assertEquals("DONE", TaskValues.status(Task.Statut.TERMINEE));
  }

  @Test
  void rejectsUnknownPriorityOrStatus() {
    assertThrows(IllegalArgumentException.class, () -> TaskValues.priority("CRITICAL"));
    assertThrows(IllegalArgumentException.class, () -> TaskValues.status("CANCELLED"));
  }

  @Test
  void keepsCompletedStatusAndProgressConsistent() {
    Task completed = new Task();
    completed.setStatut(Task.Statut.TERMINEE);
    TaskValues.normalizeProgress(completed, 40);
    assertEquals(100, completed.getPourcentageAvancement());

    Task fullyProgressed = new Task();
    TaskValues.normalizeProgress(fullyProgressed, 100);
    assertEquals(Task.Statut.TERMINEE, fullyProgressed.getStatut());
    assertEquals(100, fullyProgressed.getPourcentageAvancement());
  }
}
