use crate::{
    models::highlights::Highlights,
    repositories::highlights_repository::HighlightsRepository,
    services::emissions_service::EmissionsService,
};

// TODO: replace with a real calculation once its ready
const GREEN_ENERGY_PERCENT_PLACEHOLDER: f64 = 82.0;

#[derive(Clone)]
pub struct HighlightsService {
    repository: HighlightsRepository,
    emissions: EmissionsService,
}

impl HighlightsService {
    pub fn new(repository: HighlightsRepository, emissions: EmissionsService) -> Self {
        Self { repository, emissions }
    }

    pub async fn get_highlights(&self, year: i32) -> Result<Option<Highlights>, sqlx::Error> {
        let Some(stats) = self.repository.get_yearly_stats(year).await? else {
            return Ok(None);
        };

        let emissions = self.emissions.calculate_emissions(year).await?;
        let total_kg: f64 = emissions
            .categories
            .values()
            .flat_map(|items| items.values())
            .sum();

        Ok(Some(Highlights {
            year,
            total_emissions_tonnes: total_kg / 1000.0,
            offices: stats.offices,
            digital_products: stats.digital_products,
            green_energy_percent: GREEN_ENERGY_PERCENT_PLACEHOLDER,
        }))
    }
}