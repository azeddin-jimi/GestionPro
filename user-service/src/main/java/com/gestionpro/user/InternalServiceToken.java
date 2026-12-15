package com.gestionpro.user;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Component
public class InternalServiceToken {
  private final String expectedToken;

  public InternalServiceToken(@Value("${gestionpro.internal-service-token:}") String expectedToken) {
    this.expectedToken = expectedToken;
  }

  public boolean matches(String candidate) {
    return !expectedToken.isBlank() && candidate != null && MessageDigest.isEqual(
      expectedToken.getBytes(StandardCharsets.UTF_8), candidate.getBytes(StandardCharsets.UTF_8));
  }
}
