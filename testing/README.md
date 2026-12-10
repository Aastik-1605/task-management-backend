# Backend Testing Documentation

## Task Management System — Authentication Testing

> **Recovery note:** The test scripts in this folder were reconstructed from the available project conversation history after the original temporary scripts had been deleted. They preserve the testing scenarios and implementation details that were explicitly recorded, but they should **not** be treated as byte-for-byte copies of the original deleted files. Where the original source was not available, the script is a practical reconstruction and should be reviewed against the current project before being committed as the canonical test suite.

---

## 1. Purpose

This directory preserves the development-time tests used while building the authentication subsystem of the Task Management System.

The goal was not only to test final HTTP endpoints, but to verify security-sensitive backend components independently:

- password hashing and comparison
- OTP generation/storage/verification
- Redis TTL and rate/cooldown behavior
- email delivery through Nodemailer/Ethereal during development
- JWT/access-token generation
- refresh-token generation and hashing
- refresh-token parsing
- MongoDB-backed authentication session creation
- refresh-token validation

These tests also serve as evidence that important security and persistence logic was deliberately exercised during development.

---

## 2. Current testing structure

```text
testing/
├── auth/
│   ├── test-password.js
│   └── test-otp.js
│
├── email/
│   └── test-email.js
│
├── session/
│   ├── test-session-creation.js
│   └── test-refresh-token-validation.js
│
└── token/
    └── test-token.js
```

The project can later evolve these scripts into a formal automated test suite using a test framework. For now, they document and reproduce focused development/integration checks.

---

## 3. Password / bcrypt testing

### What was tested

The password utility was tested for:

- password hashing
- successful comparison of the original password
- rejection of an incorrect password
- OTP hashing
- successful OTP comparison
- rejection of an incorrect OTP

### Security concepts verified

- Passwords are not stored as plaintext.
- bcrypt is used for password/OTP hashing.
- The same comparison utility can safely handle numeric OTP values after converting them to strings.
- Incorrect credentials return `false` from the comparison operation.

---

## 4. OTP / Redis testing

The OTP implementation uses Redis for short-lived authentication state.

### Behaviors tested

#### OTP TTL

An OTP is stored with:

```text
OTP_TTL = 300 seconds
```

The Redis TTL was checked after storing the OTP.

#### Correct OTP

A generated OTP was successfully verified for the correct user.

#### OTP replay

After successful verification, the OTP was deleted. Attempting to use the same OTP again was rejected.

#### Maximum incorrect attempts

The configured maximum was:

```text
OTP_MAX_ATTEMPTS = 5
```

After five incorrect attempts, the OTP and attempt counter were deleted.

#### Resend cooldown

The resend protection uses Redis:

```text
SET key value NX EX
```

The behavior verified was:

1. First resend request succeeds.
2. A second request during the cooldown is rejected.
3. Redis TTL represents the remaining cooldown.
4. After the cooldown expires, another request can succeed.

### Important design concept

`SET NX EX` provides an atomic "set only if the key does not already exist, with expiration" operation. This avoids a race between checking for an existing cooldown key and creating it.

---

## 5. Email testing

Development email delivery uses:

- Nodemailer
- Ethereal

The test sends a sample OTP email and obtains the Ethereal preview URL.

### Important limitation

Ethereal captures test emails for inspection. It does not represent production email delivery.

For production, the email infrastructure will need a real transactional email provider.

The current email service also logs the preview URL during development. That should not be treated as production-safe logging.

---

## 6. JWT / access-token testing

The token utility was tested for access-token generation.

The access token contains:

```text
sub
role
iat
exp
```

The configured access-token lifetime is:

```text
15 minutes
```

which corresponds to:

```text
900 seconds
```

The signing algorithm is explicitly configured as:

```text
HS256
```

### Architectural distinction

The access token is short-lived and intended to carry authentication claims.

The refresh credential is handled separately and is backed by server-side session state.

---

## 7. Refresh-token design testing

The refresh credential has the structure:

```text
tokenId.secret
```

The database stores:

```text
tokenId
refreshTokenHash
tokenFamilyId
expiresAt
revokedAt
```

The raw secret is not stored.

The secret is hashed using SHA-256 before persistence.

### Tested relationships

Session creation was tested against MongoDB using a real user ID.

The test verified:

- refresh token was generated
- token ID matched the prefix of the refresh token
- refresh secret was generated
- secret length was 128 hexadecimal characters
- refresh token hash was generated
- hash length was 64 hexadecimal characters
- token family ID was generated
- expiration was approximately 30 days
- `revokedAt` initially remained `null`

The configured session TTL is:

```text
2592000 seconds
```

which is 30 days.

---

## 8. Refresh-token parsing testing

The parser accepts the expected:

```text
tokenId.secret
```

format.

### Valid case

A generated refresh credential was successfully parsed into:

```js
{
  tokenId,
  secret
}
```

### Invalid cases tested

- missing separator
- empty secret
- empty token ID
- empty input
- non-string input

Malformed values return:

```text
null
```

### Architectural responsibility

The parser only validates credential structure.

It does **not**:

- query MongoDB
- check expiration
- check revocation
- compare the secret
- make HTTP decisions

Those responsibilities belong to the refresh-token validation service.

---

## 9. Refresh-token validation

The validation flow being implemented is:

```text
Raw refresh token
        |
        v
Parse token
        |
        +---- malformed --> reject
        |
        v
Extract tokenId + secret
        |
        v
Find session by tokenId
        |
        +---- no session --> reject
        |
        v
Check revokedAt
        |
        +---- revoked --> reject
        |
        v
Check expiresAt
        |
        +---- expired --> reject
        |
        v
Hash presented secret
        |
        v
Compare with stored refreshTokenHash
        |
        +---- mismatch --> reject
        |
        v
Valid refresh credential
```

### Validation cases

The dedicated validation test covers:

1. valid refresh token
2. malformed refresh token
3. unknown token ID
4. revoked session
5. expired session
6. wrong secret

The service returns the validated session because later refresh-token rotation needs information such as:

```text
userId
tokenFamilyId
expiresAt
```

---

## 10. Authentication testing progress

### Completed / tested

- [x] bcrypt password hashing
- [x] bcrypt password comparison
- [x] OTP hashing/comparison
- [x] OTP generation
- [x] OTP Redis storage
- [x] OTP TTL
- [x] OTP successful verification
- [x] OTP replay rejection
- [x] OTP maximum-attempt handling
- [x] OTP resend cooldown
- [x] Nodemailer/Ethereal email sending
- [x] JWT access-token generation
- [x] Refresh-token generation
- [x] Refresh-token secret hashing
- [x] Session creation in MongoDB
- [x] Refresh-token parsing

### Currently being implemented

- [ ] Refresh-token validation
- [ ] Refresh-token rotation
- [ ] Refresh-token reuse detection

### Remaining authentication testing

- [ ] Login flow
- [ ] Auto-login after email verification
- [ ] Authentication middleware
- [ ] Logout
- [ ] Logout all sessions
- [ ] Session cleanup / TTL behavior
- [ ] Authentication integration tests
- [ ] Security hardening tests

---

## 11. Interview discussion points

The testing work gives several useful interview discussion points.

### "How did you test your authentication system?"

A concise answer:

> "I tested security-critical components independently before integrating them into the API flow. For OTPs I verified TTL, successful verification, replay prevention, maximum failed attempts, and resend cooldown. For refresh tokens I tested credential parsing, session persistence, expiration, revocation, and secret validation. I also tested the MongoDB session lifecycle and JWT generation separately."

### "Why did you test individual services instead of only the endpoints?"

Because authentication contains security boundaries that are easier to reason about when isolated.

For example:

```text
Token parsing
Session lookup
Session state
Secret verification
Rotation
Reuse detection
```

Each can be verified independently before composing the complete authentication flow.

### "What did you test for refresh tokens?"

The important security properties are:

1. malformed credentials are rejected
2. unknown sessions are rejected
3. revoked sessions are rejected
4. expired sessions are rejected
5. possession of a token ID alone is insufficient
6. the presented secret must match the stored hash
7. old credentials must eventually be rejected after rotation

---

## 12. Future testing direction

These scripts are useful development artifacts, but the project should eventually move toward a formal automated test structure.

The likely progression is:

```text
Manual development scripts
        ↓
Focused service tests
        ↓
Integration tests
        ↓
API endpoint tests
        ↓
Automated regression suite
        ↓
Security / edge-case coverage
```

The goal is to preserve the reasoning behind the tests while making them repeatable and suitable for CI.

---

## 13. Important cleanup

Some of these scripts create real MongoDB sessions or Redis keys.

During development, test data should be cleaned up or isolated from normal application data.

Before treating these scripts as the final canonical test suite, review:

- MongoDB test data cleanup
- Redis test-key cleanup
- test database configuration
- test environment variables
- email test credentials
- production logging restrictions
- formal test-runner integration

---

## 14. Current project testing philosophy

Testing is being treated as part of backend engineering rather than as a final step after implementation.

For each security-sensitive feature:

```text
Design
  ↓
Implement
  ↓
Test expected behavior
  ↓
Test failure cases
  ↓
Test security boundaries
  ↓
Integrate
  ↓
Regression test
```

This approach is especially important for authentication because correctness includes both:

```text
"valid credentials work"
```

and:

```text
"invalid / expired / revoked / replayed credentials do not work"
```
