# Speed Up Backend Tests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `petclinic-backend` test suite wall-clock time from ~40s to ~20s by removing a redundant `@DirtiesContext` and enabling Surefire parallel forks.

**Architecture:** Two independent changes — one test annotation fix, one Maven plugin config addition. No production code changes. No new dependencies.

**Tech Stack:** Java 21, Spring Boot 3.5, Maven Surefire plugin, Zonky embedded Postgres, JUnit 5.

## Global Constraints

- Do not change any test logic or assertions.
- Do not add new Maven dependencies.
- All existing tests must continue to pass after each task.
- Line length ≤ 120 chars.

---

### Task 1: Remove redundant `@DirtiesContext` from `CreateVisitToolTest`

**Files:**
- Modify: `petclinic-backend/src/test/java/victor/training/petclinic/mcp/CreateVisitToolTest.java:17-18,32`

**Why:** `@DirtiesContext(classMode = AFTER_EACH_TEST_METHOD)` tears down and rebuilds the Spring `ApplicationContext` after every test method. The class is already `@Transactional`, which rolls back the database after each test — so the context eviction is unnecessary and wastes several seconds per test method.

- [ ] **Step 1: Remove the `@DirtiesContext` annotation and its import**

In `petclinic-backend/src/test/java/victor/training/petclinic/mcp/CreateVisitToolTest.java`, delete these two lines:

```java
// DELETE this import (line ~17):
import org.springframework.test.annotation.DirtiesContext;

// DELETE this annotation (line ~32):
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
```

The class header should now look like:

```java
@SpringBootTest
@AutoConfigureEmbeddedDatabase(provider = AutoConfigureEmbeddedDatabase.DatabaseProvider.ZONKY)
@Transactional
class CreateVisitToolTest {
```

- [ ] **Step 2: Run only this test class to verify it still passes**

```bash
cd petclinic-backend
mvn test -Dtest=CreateVisitToolTest -q
```

Expected output (last lines):
```
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

- [ ] **Step 3: Commit**

```bash
git add petclinic-backend/src/test/java/victor/training/petclinic/mcp/CreateVisitToolTest.java
git commit -m "test: remove redundant @DirtiesContext from CreateVisitToolTest

The class is @Transactional so each test already rolls back — no need
to evict the ApplicationContext after every method.

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 2: Enable Surefire parallel test forks

**Files:**
- Modify: `petclinic-backend/pom.xml:283` (insert before the closing `</plugins>` tag at line 284)

**Why:** Without any Surefire config, Maven runs one test class at a time. With `forkCount=4` and `reuseForks=true`, Maven spawns 4 JVM processes that each handle a subset of test classes concurrently. Zonky embedded Postgres is safe with multiple forks: each forked JVM gets its own in-process Postgres instance with no port conflicts.

- [ ] **Step 1: Add the Surefire plugin block to pom.xml**

In `petclinic-backend/pom.xml`, insert the following block **before** the closing `</plugins>` tag (currently line 284, after the `maven-compiler-plugin` closing `</plugin>` tag at line 283):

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

The end of the `<plugins>` block should look like:

```xml
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-compiler-plugin</artifactId>
                <configuration>
                    ...
                </configuration>
            </plugin>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-surefire-plugin</artifactId>
                <configuration>
                    <forkCount>4</forkCount>
                    <reuseForks>true</reuseForks>
                </configuration>
            </plugin>
        </plugins>
    </build>
```

- [ ] **Step 2: Run the full test suite and verify all tests pass**

```bash
cd petclinic-backend
time mvn test -q 2>&1 | tail -5
```

Expected: `BUILD SUCCESS` in ≤ 20 seconds wall-clock (down from ~40s). Test failures count should be 0 (or same as before Task 1 if any pre-existing failures exist).

- [ ] **Step 3: Commit**

```bash
git add petclinic-backend/pom.xml
git commit -m "build: enable Surefire parallel forks (forkCount=4)

Runs 4 JVM forks concurrently to parallelize the test suite.
Zonky embedded Postgres is fork-safe: each JVM gets its own instance.

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
