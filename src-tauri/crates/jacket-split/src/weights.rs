//! Learned weights (logistic regression on edge features).
//! Trained on 573 hand-checked jackets with a spine (four sets checked by Gun, Dec 2026).
//! The column models no longer see the distance to the usual spine position:
//! position is handled by the pair step (spine centred on the jacket, common widths).
#![allow(clippy::excessive_precision, reason = "learned numbers are written with every digit the training script printed, so the Rust copy matches the training output exactly; f32 rounds them the same way")]

pub const N_FEAT: usize = 34;
pub const LEFT_W: [f32; N_FEAT] = [-1.495554857e-01, -8.587407174e+00, 1.588859389e+00, -7.023489319e-01, 2.274723412e+00, 1.403656896e+00, 3.271687578e+00, -1.112374618e+01, 9.135713339e+00, 4.804513358e-01, 5.817131445e+00, -1.702328893e+00, -2.772834796e-01, 1.425491630e+00, -1.075994089e+01, -2.559625448e-01, 2.390570130e+00, 4.976867234e+00, 8.497837984e-01, 2.450525813e-01, 4.490576342e+00, 1.463846532e+00, -2.555703424e-01, 6.213872209e-01, 2.226475118e+00, 7.577567291e-01, 3.244143656e-01, -1.251460974e+00, -5.961333004e+00, -2.338387076e+00, 6.661656817e+00, 2.218917587e-01, -6.150294338e+00, 1.903791673e+00];
pub const LEFT_B: f32 = -2.650206406e+00;
pub const RIGHT_W: [f32; N_FEAT] = [-1.671750031e+00, -5.180593725e+00, 9.350644456e-01, -1.185130290e-01, 2.725104067e+00, 3.399646904e+00, 2.415763817e+00, -5.693688512e+00, 6.099602943e+00, 6.284755091e-01, 3.826754135e+00, -1.917582032e+00, -1.858042999e+00, 1.620545637e+00, -7.873821449e+00, 1.483269715e+00, 1.299132886e+00, 5.266375840e+00, 4.042618108e-02, 3.188922361e-01, 1.914211035e+00, -3.741286772e+00, 3.157165154e-01, 1.530006065e+00, 1.744785462e+00, 1.704172685e+00, 1.714411434e+00, 5.975929567e+00, -8.736263729e+00, 1.489160211e+00, -2.455412851e-01, -3.444405551e-01, -3.296777857e+00, 1.375783572e+00];
/// Lowest score a single column can get (see `split_native`).
pub const EDGE_FLOOR: f32 = -3.0;
pub const RIGHT_B: f32 = -5.505731744e+00;

/// Spine / no-spine classifier over 13 numbers taken at the chosen pair:
/// [score, long line, st30 full L/R, bands L/R, top L/R, bottom L/R, st15 band max L/R, crossing].
/// Trained on 645 landscape scans (573 with spine, 72 without or not a cover).
pub const NOSPINE_W: [f32; 13] = [-2.785156599e-01, -9.424251992e+00, -2.447979436e+00, 9.068988144e-01, -7.219768137e-01, -4.921029696e-01, 7.281821602e-01, 9.812134398e-01, -9.420824560e-01, -4.702284401e-01, -5.572648284e+00, -2.709760915e+00, 2.583494472e+01];
pub const NOSPINE_B: f32 = 6.559383948e+00;
/// no_spine at or above this means no spine.
pub const NOSPINE_T: f32 = 1.0;
/// If almost no picture crosses either spine edge (crossing below this), the
/// strip is kept as a spine even when the edges are faint.
pub const CROSS_MIN: f32 = 0.03;

/// Below this edge density (and without a clear spine) the image is not a cover.
pub const NOTCOVER_DENSITY: f32 = 0.03;

/// Percent sure (logistic over joint score, lead over the runner-up pair,
/// spine classifier), fitted on leave-one-set-out results of 573 jackets.
pub const SURE_W: [f32; 3] = [0.305, 0.498, -0.102];
pub const SURE_B: f32 = 0.7;
