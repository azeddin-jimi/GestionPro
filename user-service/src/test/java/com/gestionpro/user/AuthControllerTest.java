package com.gestionpro.user;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AuthControllerTest {
  private final UserRepository users = mock(UserRepository.class);
  private final JwtService jwt = mock(JwtService.class);
  private final PasswordEncoder encoder = mock(PasswordEncoder.class);
  private final NotificationService notifications = mock(NotificationService.class);
  private final AuthController controller = new AuthController(users, jwt, encoder, notifications);

  @Test
  void memberCannotSetAnAccountPassword() {
    User member = user(12L, "member@example.com", User.Role.MEMBRE);
    when(users.findByEmail(member.getEmail())).thenReturn(Optional.of(member));
    Dtos.UpdateUserRequest request = new Dtos.UpdateUserRequest(
      member.getNom(), member.getPrenom(), member.getTelephone(), null, null, "123456789");

    ResponseStatusException exception = assertThrows(ResponseStatusException.class,
      () -> controller.update(member.getId(), request, authentication(member.getEmail(), "MEMBRE")));

    assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
    verify(users, never()).save(any(User.class));
    verifyNoInteractions(encoder);
  }

  @Test
  void administratorStoresOnlyTheEncodedPassword() {
    User administrator = user(1L, "admin@example.com", User.Role.ADMIN);
    when(users.findByEmail(administrator.getEmail())).thenReturn(Optional.of(administrator));
    when(users.findById(administrator.getId())).thenReturn(Optional.of(administrator));
    when(encoder.encode("123456789")).thenReturn("bcrypt-hash");
    when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
    Dtos.UpdateUserRequest request = new Dtos.UpdateUserRequest(
      administrator.getNom(), administrator.getPrenom(), administrator.getTelephone(), null, null, "123456789");

    controller.update(administrator.getId(), request, authentication(administrator.getEmail(), "ADMIN"));

    assertEquals("bcrypt-hash", administrator.getPassword());
    verify(users).save(administrator);
    verify(encoder).encode("123456789");
  }

  @Test
  void projectManagerCannotListAllUsers() {
    ResponseStatusException exception = assertThrows(ResponseStatusException.class,
      () -> controller.all(authentication("manager@example.com", "CHEF_PROJET")));

    assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
    verifyNoInteractions(users);
  }

  private User user(Long id, String email, User.Role role) {
    User user = new User();
    user.setId(id);
    user.setEmail(email);
    user.setNom("Test");
    user.setPrenom("User");
    user.setRole(role);
    return user;
  }

  private Authentication authentication(String email, String role) {
    return new UsernamePasswordAuthenticationToken(email, "",
      List.of(new SimpleGrantedAuthority("ROLE_" + role)));
  }
}
