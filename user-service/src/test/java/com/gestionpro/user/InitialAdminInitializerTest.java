package com.gestionpro.user;

import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class InitialAdminInitializerTest {
  private final UserRepository users = mock(UserRepository.class);
  private final PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);

  @Test
  void leavesTheDatabaseUntouchedWhenBootstrapIsNotConfigured() throws Exception {
    InitialAdminInitializer initializer = initializer("", "");

    initializer.run(new DefaultApplicationArguments(new String[0]));

    verifyNoInteractions(users, passwordEncoder);
  }

  @Test
  void promotesConfiguredAccountOnceAndHashesItsPassword() throws Exception {
    User existing = new User();
    existing.setEmail("owner@example.com");
    existing.setRole(User.Role.MEMBRE);
    existing.setActif(false);
    when(users.findByEmail("owner@example.com")).thenReturn(Optional.of(existing));
    when(passwordEncoder.encode("a-long-initial-password")).thenReturn("bcrypt-hash");
    when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
    InitialAdminInitializer initializer = initializer(" Owner@Example.com ", "a-long-initial-password");

    initializer.run(new DefaultApplicationArguments(new String[0]));
    initializer.run(new DefaultApplicationArguments(new String[0]));

    assertEquals(User.Role.ADMIN, existing.getRole());
    assertEquals("bcrypt-hash", existing.getPassword());
    assertTrue(existing.isActif());
    verify(passwordEncoder, times(1)).encode("a-long-initial-password");
    verify(users, times(1)).save(existing);
  }

  private InitialAdminInitializer initializer(String email, String password) {
    return new InitialAdminInitializer(
      users,
      passwordEncoder,
      email,
      password,
      "GestionPro",
      "Administrator");
  }
}
