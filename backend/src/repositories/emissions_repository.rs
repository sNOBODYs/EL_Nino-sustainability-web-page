use sqlx::MySqlPool;
use std::collections::HashMap;

use crate::models::emissions::ActivityRow;

#[derive(Clone)]
pub struct EmissionsRepository {
    pool: MySqlPool,
}

impl EmissionsRepository {
    pub fn new(pool: MySqlPool) -> Self {
        Self { pool }
    }

    pub async fn get_activity_data(
        &self,
        year: i32,
    ) -> Result<Vec<ActivityRow>, sqlx::Error> {

        let rows = sqlx::query_as::<_, ActivityRow>(
            r#"
            SELECT
                a.year,
                a.category,
                a.item,
                a.label,
                a.quantity,
                a.quality,
                f.kg_co2_per_unit,
                f.unit AS factor_unit
            FROM activity_data a
            JOIN emission_factors f
                ON a.factor_key = f.factor_key
            WHERE a.year = ?
            "#
        )
            .bind(year)
            .fetch_all(&self.pool)
            .await?;

        Ok(rows)
    }

    pub async fn get_comparison_factors(&self) -> Result<HashMap<String, f64>, sqlx::Error> {
        let rows: Vec<(String, f64)> =
            sqlx::query_as("SELECT factor_key, kg_co2_per_unit FROM comparison_factors")
                .fetch_all(&self.pool)
                .await?;

        Ok(rows.into_iter().collect())
    }
}