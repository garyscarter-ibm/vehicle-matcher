-- FUCQ-497: the Return Location of an order with an existing vehicle; one stored row for now (owner ruling, 30 Nov 2026).
-- Reference data, not run-scoped.

CREATE TABLE return_locations (
  location_id text PRIMARY KEY CHECK (length(location_id) BETWEEN 1 AND 128),
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 256)
);

INSERT INTO return_locations (location_id, label)
VALUES ('bca-blackbushe', 'BCA, Blackbushe Airport, Auction Centre, Blackwater, Eversley, Camberley GU17 9LG');
