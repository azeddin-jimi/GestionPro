package com.gestionpro.member;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class MemberControllerStatisticsTest {
  private final MemberRepository members = mock(MemberRepository.class);
  private final MemberController controller = new MemberController(members, mock(UserClient.class),
    mock(ProjectClient.class), mock(TaskClient.class), mock(NotificationPublisher.class));

  @Test
  void statisticsAreRestrictedToAdministrators() {
    ResponseStatusException exception = assertThrows(ResponseStatusException.class,
      () -> controller.statistics(jwt("MEMBRE")));

    assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
    verifyNoInteractions(members);
  }

  @Test
  void administratorReceivesPersistedMembershipCount() {
    when(members.count()).thenReturn(27L);

    MemberDtos.Statistics result = controller.statistics(jwt("ADMIN"));

    assertEquals(27L, result.assignmentCount());
    verify(members).count();
  }

  @Test
  void userProjectCountsAreGroupedFromMemberships() {
    ProjectMember first = new ProjectMember();
    first.setUserId(7L);
    ProjectMember second = new ProjectMember();
    second.setUserId(7L);
    ProjectMember third = new ProjectMember();
    third.setUserId(9L);
    when(members.findAll()).thenReturn(List.of(first, second, third));

    Map<Long, Long> counts = controller.userProjectCounts(jwt("ADMIN"));

    assertEquals(Map.of(7L, 2L, 9L, 1L), counts);
  }

  private Jwt jwt(String role) {
    return Jwt.withTokenValue("token").header("alg", "none")
      .claim("role", role).claim("uid", 1L).build();
  }
}
