//! Crate docs are not item docs.
use std::collections::{HashMap, HashSet as Set};
use crate::db::{self, Pool};
pub use crate::model::Index;
mod util;

/// A keyed store.
/// Second line.
#[derive(Debug, Clone)]
pub struct Store<'a> {
    map: HashMap<&'a str, u8>,
}

pub trait Saver { fn save(&self) -> bool; }

impl<'a> Saver for Store<'a> {
    fn save(&self) -> bool { db::write(&self.map).is_ok() }
}

impl<'a> Store<'a> {
    pub fn new() -> Self { Store { map: HashMap::new() } }
    /// Look one up.
    pub(crate) fn get(&self, k: &str) -> Option<&u8> {
        let c = 'x'; let raw = r#"}{ " "#; let lt: &'a str = "a";
        util::check(k, c, raw, lt);
        self.map.get(k)
    }
}

macro_rules! log { ($($t:tt)*) => { println!($($t)*) }; }

pub const MAX: usize = 4;
type Alias = Vec<u8>;

pub async fn run(pool: Pool) -> Result<(), String> {
    let s = Store::new();
    log!("{}", s.save());
    let v = vec![1u8].into_iter().collect::<Vec<_>>();
    Ok(())
}
