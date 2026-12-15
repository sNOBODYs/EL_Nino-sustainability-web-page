use std::collections::HashMap;
use serde::Serialize;

pub struct ComparisonFactors {
    pub tree_year: f64,
    pub flight: f64,
    pub car_trip: f64,
    pub laptop: f64,
    pub household_year: f64,
}

impl ComparisonFactors {
    pub fn from_map(m: &HashMap<String, f64>) -> Option<Self> {
        Some(Self {
            tree_year: *m.get("tree_year")?,
            flight: *m.get("flight")?,
            car_trip: *m.get("car_trip")?,
            laptop: *m.get("laptop")?,
            household_year: *m.get("household_year")?,
        })
    }
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Comparison {
    pub trees: u32,
    pub flights: f64,
    pub laptops: u32,
    pub car_trips: u32,
    pub home_days: f64,
}

impl Comparison {
    pub fn from_kg(kg: f64, f: &ComparisonFactors) -> Self {
        Self {
            trees: (kg / f.tree_year).round() as u32,
            flights: ((kg / f.flight) * 10.0).round() / 10.0,
            laptops: (kg / f.laptop).round() as u32,
            car_trips: (kg / f.car_trip).round() as u32,
            home_days: ((kg / f.household_year) * 10.0).round() / 10.0,
        }
    }
}