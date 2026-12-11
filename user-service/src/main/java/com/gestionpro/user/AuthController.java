package com.gestionpro.user;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api")
public class AuthController {
  private final UserRepository repo;
  private final JwtService jwt;
  private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

  public AuthController(UserRepository repo, JwtService jwt) {
    this.repo = repo;
    this.jwt = jwt;
  }

  @PostMapping("/auth/register")
  public ResponseEntity<Dtos.AuthResponse> register(@Valid @RequestBody Dtos.RegisterRequest request) {
    String email = normalizeEmail(request.email());
    if (repo.existsByEmail(email)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette adresse e-mail est déjà utilisée.");
    }

    User user = new User();
    user.setNom(request.nom().trim());
    user.setPrenom(request.prenom().trim());
    user.setEmail(email);
    user.setTelephone(request.telephone());
    user.setPassword(encoder.encode(request.password()));
    user = repo.save(user);
    return ResponseEntity.status(HttpStatus.CREATED)
      .body(new Dtos.AuthResponse(jwt.generate(user), Dtos.UserResponse.from(user)));
  }

  @PostMapping("/auth/login")
  public Dtos.AuthResponse login(@Valid @RequestBody Dtos.LoginRequest request) {
    User user = repo.findByEmail(normalizeEmail(request.email()))
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiants invalides."));
    if (!user.isActif() || !encoder.matches(request.password(), user.getPassword())) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiants invalides.");
    }
    return new Dtos.AuthResponse(jwt.generate(user), Dtos.UserResponse.from(user));
  }

  @GetMapping("/users")
  public List<Dtos.UserResponse> all(Authentication authentication) {
    requireProjectManager(authentication);
    return repo.findAll().stream().map(Dtos.UserResponse::from).toList();
  }

  @GetMapping("/users/options")
  public List<Dtos.UserOption> options() {
    return repo.findAll().stream().map(Dtos.UserOption::from).toList();
  }

  @GetMapping("/users/{id}")
  public Dtos.UserResponse get(@PathVariable("id") Long id, Authentication authentication) {
    User requester = currentUser(authentication);
    if (!requester.getId().equals(id) && !hasRole(authentication, User.Role.ADMIN)
      && !hasRole(authentication, User.Role.CHEF_PROJET)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas consulter ce profil.");
    }
    return Dtos.UserResponse.from(findUser(id));
  }

  @GetMapping("/users/{id}/exists")
  public ResponseEntity<Void> exists(@PathVariable("id") Long id) {
    if (!repo.existsById(id)) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable.");
    }
    return ResponseEntity.noContent().build();
  }

  @PutMapping("/users/{id}")
  public Dtos.UserResponse update(@PathVariable("id") Long id, @Valid @RequestBody Dtos.UpdateUserRequest request,
                                  Authentication authentication) {
    User requester = currentUser(authentication);
    boolean administrator = hasRole(authentication, User.Role.ADMIN);
    if (!requester.getId().equals(id) && !administrator) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que votre profil.");
    }
    if (request.role() != null && !administrator) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul un administrateur peut modifier un rôle.");
    }

    User user = findUser(id);
    user.setNom(request.nom().trim());
    user.setPrenom(request.prenom().trim());
    user.setTelephone(request.telephone());
    if (request.role() != null) {
      try {
        user.setRole(User.Role.valueOf(request.role()));
      } catch (IllegalArgumentException exception) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle invalide.");
      }
    }
    return Dtos.UserResponse.from(repo.save(user));
  }

  @DeleteMapping("/users/{id}")
  public ResponseEntity<Void> delete(@PathVariable("id") Long id) {
    if (!repo.existsById(id)) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable.");
    }
    repo.deleteById(id);
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/users/me")
  public Dtos.UserResponse me(Authentication authentication) {
    return Dtos.UserResponse.from(currentUser(authentication));
  }

  private User findUser(Long id) {
    return repo.findById(id)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
  }

  private User currentUser(Authentication authentication) {
    return repo.findByEmail(authentication.getName())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur authentifié introuvable."));
  }

  private void requireProjectManager(Authentication authentication) {
    if (!hasRole(authentication, User.Role.ADMIN) && !hasRole(authentication, User.Role.CHEF_PROJET)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès réservé aux responsables de projet.");
    }
  }

  private boolean hasRole(Authentication authentication, User.Role role) {
    String authority = "ROLE_" + role.name();
    return authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).anyMatch(authority::equals);
  }

  private String normalizeEmail(String email) {
    return email.trim().toLowerCase(Locale.ROOT);
  }
}
