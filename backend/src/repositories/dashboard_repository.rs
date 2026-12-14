use sqlx::MySqlPool;

use crate::models::dashboard::{DashboardActivityRow, RowWrite};

#[derive(Clone)]
pub struct DashboardRepository {
    pool: MySqlPool,
}

impl DashboardRepository {
    pub fn new(pool: MySqlPool) -> Self {
        Self { pool }
    }

    pub async fn activity_rows(&self, year: i32) -> sqlx::Result<Vec<DashboardActivityRow>> {
        // CAST: sqlx can fail to decode a MySQL ENUM straight into a String
        sqlx::query_as(
            "SELECT category, item, factor_key, quantity, CAST(quality AS CHAR) AS quality
             FROM activity_data WHERE year = ?",
        )
            .bind(year)
            .fetch_all(&self.pool)
            .await
    }

    /// (offices, digital_products)
    pub async fn yearly_stats(&self, year: i32) -> sqlx::Result<Option<(Option<i32>, Option<i32>)>> {
        sqlx::query_as("SELECT offices, digital_products FROM yearly_stats WHERE year = ?")
            .bind(year)
            .fetch_optional(&self.pool)
            .await
    }

    pub async fn save(
        &self,
        year: i32,
        writes: Vec<RowWrite>,
        stats: Option<(i32, i32)>,
    ) -> sqlx::Result<()> {
        let mut tx = self.pool.begin().await?;

        for w in &writes {
            let f = w.field;

            // blank field = unknown = no row (the columns are NOT NULL)
            let Some(quantity) = w.quantity else {
                sqlx::query(
                    "DELETE FROM activity_data
                     WHERE year = ? AND category = ? AND item = ? AND factor_key = ?",
                )
                    .bind(year)
                    .bind(f.category)
                    .bind(f.item)
                    .bind(f.factor_key)
                    .execute(&mut *tx)
                    .await?;
                continue;
            };

            let existing: Option<i32> = sqlx::query_scalar(
                "SELECT id FROM activity_data
                 WHERE year = ? AND category = ? AND item = ? AND factor_key = ? LIMIT 1",
            )
                .bind(year)
                .bind(f.category)
                .bind(f.item)
                .bind(f.factor_key)
                .fetch_optional(&mut *tx)
                .await?;

            match existing {
                Some(id) => {
                    sqlx::query("UPDATE activity_data SET quantity = ?, quality = ? WHERE id = ?")
                        .bind(quantity)
                        .bind(&w.quality)
                        .bind(id)
                        .execute(&mut *tx)
                        .await?;
                }
                None => {
                    sqlx::query(
                        "INSERT INTO activity_data (year, category, item, label, quantity, factor_key, quality)
                         VALUES (?, ?, ?, ?, ?, ?, ?)",
                    )
                        .bind(year)
                        .bind(f.category)
                        .bind(f.item)
                        .bind(f.label)
                        .bind(quantity)
                        .bind(f.factor_key)
                        .bind(&w.quality)
                        .execute(&mut *tx)
                        .await?;
                }
            }
        }

        // yearly_stats columns are NOT NULL: only write when both numbers are given
        if let Some((offices, products)) = stats {
            sqlx::query(
                "INSERT INTO yearly_stats (year, offices, digital_products) VALUES (?, ?, ?)
                 ON DUPLICATE KEY UPDATE offices = VALUES(offices), digital_products = VALUES(digital_products)",
            )
                .bind(year)
                .bind(offices)
                .bind(products)
                .execute(&mut *tx)
                .await?;
        }

        tx.commit().await
    }
}