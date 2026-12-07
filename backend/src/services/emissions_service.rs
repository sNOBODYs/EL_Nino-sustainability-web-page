use std::collections::BTreeMap;

use crate::{
    models::emissions::EmissionsResponse,
    models::comparisons::{Comparison, ComparisonFactors},
    repositories::emissions_repository::EmissionsRepository,
};

#[derive(Clone)]
pub struct EmissionsService {
    repository: EmissionsRepository,
}
//the quality is as good as the lowest for the whole category
fn quality_rank(q: &str) -> u8 {
    match q {
        "poor" => 0,
        "decent" => 1,
        "good" => 2,
        _ => 3,
    }
}

impl EmissionsService {
    pub fn new(repository: EmissionsRepository) -> Self {
        Self { repository }
    }

    pub async fn calculate_emissions(
        &self,
        year: i32,
    ) -> Result<EmissionsResponse, sqlx::Error> {

        let rows = self.repository
            .get_activity_data(year)
            .await?;

        let mut categories: BTreeMap<
            String,
            BTreeMap<String, f64>
        > = BTreeMap::new();

        let mut quality: BTreeMap<String, BTreeMap<String, String>> = BTreeMap::new();

        for row in rows {
            let emissions = row.quantity * row.kg_co2_per_unit;

            if let Some(q) = row.quality.as_deref() {
                let slot = quality
                    .entry(row.category.clone())
                    .or_default()
                    .entry(row.item.clone())
                    .or_insert_with(|| q.to_string());
                if quality_rank(q) < quality_rank(slot.as_str()) {
                    *slot = q.to_string();
                }
            }

            *categories
                .entry(row.category)
                .or_default()
                .entry(row.item)
                .or_insert(0.0) += emissions;
        }

        Ok(EmissionsResponse {
            year,
            unit: "kg CO₂e".to_string(),
            categories,
            quality,
        })
    }
    
    pub async fn calculate_comparisons(
        &self,
        year: i32,
    ) -> Result<BTreeMap<String, Comparison>, sqlx::Error> {
        let emissions = self.calculate_emissions(year).await?;

        let map = self.repository.get_comparison_factors().await?;
        let factors = ComparisonFactors::from_map(&map).ok_or_else(|| {
            sqlx::Error::Protocol("comparison_factors is missing a required key".into())
        })?;

        Ok(emissions
            .categories
            .iter()
            .map(|(name, items)| {
                let total: f64 = items.values().sum();
                (name.clone(), Comparison::from_kg(total, &factors))
            })
            .collect())
    }
}