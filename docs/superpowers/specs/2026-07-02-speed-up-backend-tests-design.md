# Design: Speed Up petclinic-backend Tests

**Date**: 2026-07-02  
**Baseline**: ~40 seconds wall-clock (`mvn test`)  
**Target**: ~15–20 seconds (50–60% reduction)

---

## Problem

The `petclinic-backend` test suite takes ~40 seconds due to two fixable issues:

1. **`CreateVisitToolTest` misuses `@DirtiesContext`** — `AFTER_EACH_TEST_METHOD` forces a full Spring ApplicationContext teardown and rebuild after every test method. The class is already `@Transactional` (rollback-per-test), making context eviction unnecessary. This is a correctness bug masquerading as a safety measure.

2. **Sequential test execution** — Maven Surefire runs one test class at a time (default). With 24 `@SpringBootTest` classes, there's no parallelism even on multi-core machines.

---

## Changes

### Change 1: Remove `@DirtiesContext` from `CreateVisitToolTest`

**File**: `petclinic-backend/src/test/java/victor/training/petclinic/mcp/CreateVisitToolTest.java`

Remove `@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)` and its import.

**Why safe**: The class already has `@Transactional`, which rolls back the database after each test method. No Spring beans are statefully mutated between tests, so there's nothing for `@DirtiesContext` to clean up.

### Change 2: Configure Surefire Parallel Forks

**File**: `petclinic-backend/pom.xml`

Add Maven Surefire configuration with `forkCount=4` and `reuseForks=true`.

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-surefire-plugin</artifactId>
  <configuration>
    <forkCount>4</forkCount>
    <reuseForks>true</reuseForks>
  </configuration>
</plugin>
```

**Why safe**: Zonky embedded Postgres starts an in-process Postgres instance per JVM. With `forkCount=4`, each forked JVM gets its own embedded Postgres instance — no port conflicts, no shared state.

**Why `reuseForks=true`**: Each JVM process handles multiple test classes sequentially within the fork, amortizing JVM/Spring startup costs. Without this, each test class would spawn a new JVM.

---

## Context Caching Notes

The following distinct Spring context configurations exist in the test suite (each group shares one cached context):

| Config | Test classes |
|--------|-------------|
| `@SpringBootTest` + ZONKY | ~14 classes (largest group) |
| `@SpringBootTest(RANDOM_PORT)` + ZONKY | McpTomcatCustomizerTest, McpStreamableIdentityTest, CucumberSpringConfig |
| `@SpringBootTest` + ZONKY + `@ActiveProfiles("test")` | OpenApiExtractorTest, JpaMatchesDBSchemaTest |
| `@SpringBootTest(properties=security.enable=true)` + ZONKY | BasicAuthenticationConfigTest |
| `@SpringBootTest` + `@TestPropertySource(shard=pets)` + ZONKY | PetTest |
| `@SpringBootTest` + `@TestPropertySource(shard=vets)` + ZONKY | VetTest |
| `@SpringBootTest` + `@DynamicPropertySource` (no ZONKY) | OwnerSearchThroughLatencyProxyTest |

The `@ActiveProfiles("test")` pair (OpenApi + JpaMatchesDB) already intentionally shares a context — that was done by design (see comment in `JpaMatchesDBSchemaTest`).

---

## Out of Scope

- Migrating `@SpringBootTest` REST tests to `@WebMvcTest` (Option C) — large refactor, significant effort.
- Consolidating `@TestPropertySource(shard=X)` tests — training-project intent unclear.

---

## Success Criteria

- `mvn test` completes in ≤ 20 seconds
- All existing tests continue to pass
