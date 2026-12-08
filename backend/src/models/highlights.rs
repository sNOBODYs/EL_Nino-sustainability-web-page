use serde::Serialize;

#[derive(sqlx::FromRow)]
pub struct YearlyStats {
    pub year: i32,
    pub offices: i32,
    pub digital_products: i32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Highlights {
    pub year: i32,
    pub total_emissions_tonnes: f64,
    pub offices: i32,
    pub digital_products: i32,
    pub green_energy_percent: f64,
}