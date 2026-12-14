use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

#[derive(Serialize, Deserialize, Default)]
pub struct DashboardReport {
    pub year: i32,
    #[serde(default)]
    pub revision: Option<String>,
    pub inputs: HashMap<String, HashMap<String, Option<f64>>>,
    #[serde(default)]
    pub quality: HashMap<String, HashMap<String, Option<String>>>,
    #[serde(default)]
    pub suppliers: Vec<Value>, // not stored yet, always returned empty
    #[serde(default)]
    pub faqs: Vec<Value>,      // not stored yet, always returned empty
    #[serde(default)]
    pub notes: String,         // not stored yet
}

#[derive(sqlx::FromRow)]
pub struct DashboardActivityRow {
    pub category: String,
    pub item: String,
    pub factor_key: String,
    pub quantity: Option<f64>,
    pub quality: Option<String>,
}

/// Links one dashboard field to one row of activity_data.
/// `category` = dashboard section id, `item` = dashboard quality id.
pub struct FieldMap {
    pub id: &'static str,
    pub category: &'static str,
    pub item: &'static str,
    pub label: &'static str, // only used when inserting a new row
    pub factor_key: &'static str,
    pub scale: f64,          // dashboard value = database quantity * scale
}

pub struct RowWrite {
    pub field: &'static FieldMap,
    pub quantity: Option<f64>,
    pub quality: Option<String>,
}

pub static FIELDS: &[FieldMap] = &[
    FieldMap { id: "carDistanceKm",            category: "transport", item: "car",             label: "Employee commute",                        factor_key: "car_avg",           scale: 1.0 },
    FieldMap { id: "trainDistanceKm",          category: "transport", item: "train",           label: "Employee commute",                        factor_key: "train",             scale: 1.0 },
    FieldMap { id: "walkingCyclingDistanceKm", category: "transport", item: "Walking/Cycling", label: "Employee commute (cycling + walking km)", factor_key: "zero",              scale: 1.0 },
    // the DB stores millions of tokens, the dashboard asks for tokens
    FieldMap { id: "aiTokens",                 category: "digital",   item: "ai",              label: "Claude + ChatGPT",                        factor_key: "ai_tokens",         scale: 1_000_000.0 },
    FieldMap { id: "serverElectricityKwh",     category: "digital",   item: "servers",         label: "Hetzner",                                 factor_key: "hetzner_hydro",     scale: 1.0 },
    FieldMap { id: "cloudElectricityKwh",      category: "digital",   item: "cloud",           label: "Hetzner Cloud",                           factor_key: "hetzner_hydro",     scale: 1.0 },
    FieldMap { id: "enschedeElectricityKwh",   category: "offices",   item: "enschede",        label: "Electricity Enschede",                    factor_key: "electricity_audax", scale: 1.0 },
    FieldMap { id: "theHagueElectricityKwh",   category: "offices",   item: "the-hague",       label: "Electricity The Hague",                   factor_key: "electricity_audax", scale: 1.0 },
    FieldMap { id: "laptopCount",              category: "offices",   item: "bought-laptops",  label: "New laptops",                             factor_key: "laptop_production", scale: 1.0 },
];