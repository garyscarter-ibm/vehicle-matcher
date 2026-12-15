# JVM artifact for Render (which has no native Java runtime) and any OCI host.
# Build context is the REPOSITORY ROOT: the pom reads the retained policy data from ../../server/gcsp in place.
# Base images are pinned by digest: Eclipse Temurin 21.0.13+9 on Ubuntu Noble.
FROM eclipse-temurin:21.0.13_9-jdk-noble@sha256:06c1f157dacf6b68198bd9a4186dd4c34ef24e65d7bbbe2a0cf8e62571ad38c9 AS build
# mvnw verifies the pinned Maven zip checksum, so it needs unzip rather than its tar.gz fallback.
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
WORKDIR /src/services/gcsp-api
COPY services/gcsp-api/.mvn/ .mvn/
COPY services/gcsp-api/mvnw services/gcsp-api/pom.xml ./
COPY services/gcsp-api/src/ src/
COPY server/gcsp/policy/seed-v1.json /src/server/gcsp/policy/seed-v1.json
COPY server/gcsp/policy/reviewed/ /src/server/gcsp/policy/reviewed/
COPY server/gcsp/predict/records/policy-definitions.json /src/server/gcsp/predict/records/policy-definitions.json
COPY server/data/gcsp/comparison/process-only.json /src/server/data/gcsp/comparison/process-only.json
COPY docs/gcsp/models/artifacts/ /src/docs/gcsp/models/artifacts/
RUN ./mvnw -B package -DskipTests

FROM eclipse-temurin:21.0.13_9-jre-noble@sha256:0d57a8e90c2bb844c5a8e1b2b71e11eff06dad7edcfd803cd21ed4ae203b2515
WORKDIR /app
COPY --from=build /src/services/gcsp-api/target/quarkus-app/ ./
# Retain only the selected corpus, its recovery version and byte-verified display assets.
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/fleet-source.v1/active.json /app/data/vehicle-evidence/fleet-source.v1/active.json
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/fleet-source.v1/last-good.json /app/data/vehicle-evidence/fleet-source.v1/last-good.json
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/fleet-source.v1/identity-inventory.json /app/data/vehicle-evidence/fleet-source.v1/identity-inventory.json
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/fleet-source.v1/versions/28374a10e989560f036c912c4b3d6d6b22d69d5ec212aecfc3921bc202af7884/ /app/data/vehicle-evidence/fleet-source.v1/versions/28374a10e989560f036c912c4b3d6d6b22d69d5ec212aecfc3921bc202af7884/
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/fleet-source.v1/versions/9b514af9f883ce360fe7f42de16bd19d7a74f570e77cc9b6fb094f559aef9043/ /app/data/vehicle-evidence/fleet-source.v1/versions/9b514af9f883ce360fe7f42de16bd19d7a74f570e77cc9b6fb094f559aef9043/
# Generated stock reads demo-fleet.v1 (7 model lines) and fleet-plan.json beside it.
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/demo-fleet.v1/ /app/data/vehicle-evidence/demo-fleet.v1/
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/fleet-plan.json /app/data/vehicle-evidence/fleet-plan.json
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/display-images.v1.json /app/data/vehicle-evidence/display-images.v1.json
COPY --chown=0:0 server/data/gcsp/vehicle-evidence/configuration-definitions.v1.json /app/data/vehicle-evidence/configuration-definitions.v1.json
COPY --chown=0:0 assets/gcsp-vehicle-evidence/ /app/assets/gcsp-vehicle-evidence/
RUN find /app/data/vehicle-evidence /app/assets/gcsp-vehicle-evidence -type d -exec chmod 0555 {} + \
    && find /app/data/vehicle-evidence /app/assets/gcsp-vehicle-evidence -type f -exec chmod 0444 {} +
USER 1001
ENV JAVA_OPTS="-Xmx256m -XX:ReservedCodeCacheSize=80m -XX:+UseSerialGC"
# exec keeps java as PID 1 so Render's SIGTERM reaches it and shutdown is graceful.
CMD ["sh", "-c", "exec java $JAVA_OPTS -jar /app/quarkus-run.jar"]
