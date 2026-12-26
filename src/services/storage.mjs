export function comparisonResult(total, lowerOrEqual) {
  if (total < 20) return null;
  return { percentile: Math.floor(10 * lowerOrEqual / total) * 10 };
}

export function createStorage(pool) {
  return {
    async add({ action, payload, id, digest, rate, day }) {
      const db = await pool.getConnection();
      try {
        await db.beginTransaction();
        await db.execute('INSERT INTO annual_limits (rate_key, day) VALUES (?, ?)', [rate, day]);
        const messages = action === 'compare' ? payload.messages : null;
        await db.execute(
          'INSERT INTO annual_entries (id, removal_hash, action, year, version, messages, payload) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [id, digest, action, payload.year, payload.version, messages, JSON.stringify(payload)],
        );
        await db.commit();
        return true;
      } catch (error) {
        await db.rollback();
        if (error?.code === 'ER_DUP_ENTRY') return false;
        throw error;
      } finally {
        db.release();
      }
    },
    async comparison({ year, version, messages }) {
      const [[row]] = await pool.execute(
        "SELECT COUNT(*) AS total, SUM(messages <= ?) AS lower_or_equal FROM annual_entries WHERE action = 'compare' AND year = ? AND version = ?",
        [messages, year, version],
      );
      return comparisonResult(Number(row.total), Number(row.lower_or_equal));
    },
    async publication(id) {
      const [[row]] = await pool.execute(
        "SELECT payload FROM annual_entries WHERE id = ? AND action = 'publish'", [id],
      );
      return typeof row?.payload === 'string' ? JSON.parse(row.payload) : row?.payload;
    },
    async remove(digest) {
      await pool.execute('DELETE FROM annual_entries WHERE removal_hash = ?', [digest]);
    },
  };
}
