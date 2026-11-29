package com.gestionpro.user;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
@Service
public class JwtService {
  private final SecretKey key;
  public JwtService(@Value("${jwt.secret}") String secret){key=Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));}
  public String generate(User u){
    return Jwts.builder().subject(u.getEmail()).claim("role",u.getRole().name()).claim("uid",u.getId())
      .issuedAt(new Date()).expiration(new Date(System.currentTimeMillis()+86400000)).signWith(key,Jwts.SIG.HS256).compact();
  }
  public String subject(String token){return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload().getSubject();}
}
