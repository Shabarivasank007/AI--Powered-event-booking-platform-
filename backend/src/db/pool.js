import mysql from 'mysql2/promise';

export function createDatabase(config) {
  const pool = mysql.createPool({ ...config, timezone: 'Z' });
  return {
    query: async (sql, params) => (await pool.execute(sql, params))[0],
    close: () => pool.end(),
    async transaction(work) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const result = await work(async (sql, params) => (await connection.execute(sql, params))[0]);
        await connection.commit();
        return result;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
  };
}
