# Quarkus: what agents get wrong

Status: kit stack file, trialled; the source of each lesson is in the notes file. Meant to stand, with no end date.
Last checked against: Quarkus 3.33 LTS, 2026-12-01.

Read this before you change tests, test configuration or build files in a Quarkus module. It holds only the
places where an agent got Quarkus wrong. For everything else, follow the project, and the Quarkus guide for the
module's `quarkus.platform.version`. Where the project's own instructions differ, theirs win. Apply a lesson only
when its condition holds in the code you are changing.

- **Mocking a `@Singleton`.** `@InjectMock` needs a normal-scoped bean. For a `@Singleton`, add
  `@MockitoConfig(convertScopes = true)` beside the `@InjectMock`. Don't change the production bean's scope:
  scope is a production decision, and the test should prove the bean as it ships.
- **Integration tests that don't run.** A generated Quarkus pom sets `skipITs=true`. So `./mvnw verify` compiles
  `*IT` classes (`@QuarkusIntegrationTest`) and then skips them. When your change needs them, pass
  `-DskipITs=false`. A skipped IT is not a pass.
- **Metaspace errors.** When a test JVM dies with `OutOfMemoryError: Metaspace`, a bigger cap won't fix it. In one
  project, caps of 256m, 384m and 1g all failed, and an uncapped fork passed. Remove the cap. If the test-runner
  settings aren't yours to change, report this to the parent instead.
