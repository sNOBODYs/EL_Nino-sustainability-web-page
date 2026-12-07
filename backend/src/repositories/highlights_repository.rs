use sqlx::MySqlPool;

use crate::models::highlights::YearlyStats;

#[derive(Clone)]
pub struct HighlightsRepository {
    pool: MySqlPool,
}

impl HighlightsRepository {
    pub fn new(pool: MySqlPool) -> Self {
        Self { pool }
    }

    pub async fn get_yearly_stats(
        &self,
        year: i32,
    ) -> Result<Option<YearlyStats>, sqlx::Error> {
        sqlx::query_as::<_, YearlyStats>(
            r#"SELECT year, offices, digital_products FROM yearly_stats WHERE year = ?"#,
        )
            .bind(year)
            .fetch_optional(&self.pool)
            .await
    }
}