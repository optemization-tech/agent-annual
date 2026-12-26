CREATE TABLE annual_limits (
  rate_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  day DATE NOT NULL,
  KEY limits_day (day)
);

CREATE TABLE annual_entries (
  id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  removal_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  action ENUM('compare','publish') NOT NULL,
  year SMALLINT UNSIGNED NOT NULL,
  version SMALLINT UNSIGNED NOT NULL,
  messages INT UNSIGNED,
  payload JSON NOT NULL,
  UNIQUE KEY entry_removal (removal_hash),
  KEY entry_group (action, year, version, messages)
);
