use axum::{
    extract::{Query, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::models::dashboard::DashboardReport;
use crate::services::dashboard_service::DashboardService;

#[derive(Deserialize)]
pub struct YearQuery {
    year: i32,
}

type ApiError = (StatusCode, Json<Value>);

pub async fn get_report(
    State(service): State<DashboardService>,
    Query(q): Query<YearQuery>,
) -> Result<Json<DashboardReport>, ApiError> {
    match service.get_report(q.year).await {
        Ok(Some(report)) => Ok(Json(report)),
        Ok(None) => Err((StatusCode::NOT_FOUND, Json(json!({ "code": "REPORT_NOT_FOUND" })))),
        Err(e) => Err(internal(e)),
    }
}

pub async fn put_report(
    State(service): State<DashboardService>,
    Query(q): Query<YearQuery>,
    Json(body): Json<DashboardReport>,
) -> Result<Json<DashboardReport>, ApiError> {
    service.save_report(q.year, body).await.map(Json).map_err(internal)
}

fn internal(e: sqlx::Error) -> ApiError {
    eprintln!("db error: {e}");
    (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "internal error" })))
}