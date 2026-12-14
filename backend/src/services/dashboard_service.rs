use std::collections::HashMap;

use crate::models::dashboard::{DashboardReport, RowWrite, FIELDS};
use crate::repositories::dashboard_repository::DashboardRepository;

#[derive(Clone)]
pub struct DashboardService {
    repository: DashboardRepository,
}

impl DashboardService {
    pub fn new(repository: DashboardRepository) -> Self {
        Self { repository }
    }

    /// None = no data for this year (the controller turns it into REPORT_NOT_FOUND)
    pub async fn get_report(&self, year: i32) -> sqlx::Result<Option<DashboardReport>> {
        let rows = self.repository.activity_rows(year).await?;
        let stats = self.repository.yearly_stats(year).await?;
        if rows.is_empty() && stats.is_none() {
            return Ok(None);
        }

        let mut inputs: HashMap<String, HashMap<String, Option<f64>>> = HashMap::new();
        let mut quality: HashMap<String, HashMap<String, Option<String>>> = HashMap::new();

        for f in FIELDS {
            let row = rows.iter().find(|r| {
                r.category == f.category && r.item == f.item && r.factor_key == f.factor_key
            });
            inputs
                .entry(f.category.to_string())
                .or_default()
                .insert(f.id.to_string(), row.and_then(|r| r.quantity).map(|q| q * f.scale));
            quality
                .entry(f.category.to_string())
                .or_default()
                .insert(f.item.to_string(), row.and_then(|r| r.quality.clone()));
        }

        let (offices, products) = stats.unwrap_or((None, None));
        let overview = inputs.entry("overview".to_string()).or_default();
        overview.insert("officeCount".to_string(), offices.map(f64::from));
        overview.insert("digitalProducts".to_string(), products.map(f64::from));

        Ok(Some(DashboardReport {
            year,
            revision: Some("1".to_string()), // the frontend requires a non-empty string
            inputs,
            quality,
            ..Default::default()
        }))
    }

    pub async fn save_report(&self, year: i32, r: DashboardReport) -> sqlx::Result<DashboardReport> {
        let writes: Vec<RowWrite> = FIELDS
            .iter()
            .map(|f| RowWrite {
                field: f,
                quantity: r
                    .inputs
                    .get(f.category)
                    .and_then(|g| g.get(f.id))
                    .copied()
                    .flatten()
                    .map(|v| v / f.scale),
                quality: r
                    .quality
                    .get(f.category)
                    .and_then(|g| g.get(f.item))
                    .cloned()
                    .flatten()
                    .filter(|s| matches!(s.as_str(), "good" | "decent" | "poor")),
            })
            .collect();

        let stat = |id: &str| -> Option<i32> {
            r.inputs
                .get("overview")
                .and_then(|g| g.get(id))
                .copied()
                .flatten()
                .map(|v| v.round() as i32)
        };
        let stats = match (stat("officeCount"), stat("digitalProducts")) {
            (Some(o), Some(p)) => Some((o, p)),
            _ => None,
        };

        self.repository.save(year, writes, stats).await?;

        // a year saved with everything blank has no rows; that's not an error
        Ok(self.get_report(year).await?.unwrap_or_else(|| DashboardReport {
            year,
            revision: Some("1".to_string()),
            ..Default::default()
        }))
    }
}