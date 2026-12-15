package com.gestionpro.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/internal")
public class InternalUserController {
  private final UserRepository users;
  private final InternalServiceToken internalServiceToken;

  public InternalUserController(UserRepository users, InternalServiceToken internalServiceToken) {
    this.users = users;
    this.internalServiceToken = internalServiceToken;
  }

  @PostMapping("/users/lookup")
  public List<UserLookupResponse> lookup(
      @RequestHeader(name = "X-Internal-Service-Token", required = false) String token,
      @Valid @RequestBody UserLookupRequest request) {
    if (!internalServiceToken.matches(token)) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Service interne non autorisé.");
    }
    return users.findAllById(request.userIds()).stream().map(UserLookupResponse::from).toList();
  }

  public record UserLookupRequest(@NotEmpty @Size(max = 500) List<@NotNull Long> userIds) {}
  public record UserLookupResponse(Long id, String nom, String prenom, String email,
      String role, boolean actif, LocalDateTime dateCreation) {
    static UserLookupResponse from(User user) {
      return new UserLookupResponse(user.getId(), user.getNom(), user.getPrenom(), user.getEmail(),
        user.getRole().name(), user.isActif(), user.getDateCreation());
    }
  }
}
