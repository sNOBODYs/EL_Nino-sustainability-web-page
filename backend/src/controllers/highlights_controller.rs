use axum::{
    extract::{Query, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{models::highlights::Highlights, services::highlights_service::HighlightsService};

#[derive(Deserialize)]
pub struct YearQuery {
    year: i32,
}

pub async fn get_highlights(
    State(service): State<HighlightsService>,
    Query(q): Query<YearQuery>,
) -> Result<Json<Highlights>, (StatusCode, Json<Value>)> {
    match service.get_highlights(q.year).await {
        Ok(Some(highlights)) => Ok(Json(highlights)),
        Ok(None) => Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "No highlights for that year" })),
        )),
        Err(e) => {
            eprintln!("Highlights error: {e}");
            Err((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": "Could not retrieve highlights" })),
            ))
        }
    }
}