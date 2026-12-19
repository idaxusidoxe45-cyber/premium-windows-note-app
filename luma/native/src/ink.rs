//! Swept round nib. All filled contours have the same winding, so a single
//! nonzero fill gives union coverage, even with translucent ink.
#[derive(Clone, Copy, Debug)]
pub struct Disc {
    pub x: f64,
    pub y: f64,
    pub r: f64,
}
impl Disc {
    pub fn new(x: f64, y: f64, pressure: Option<f64>, width: f64, previous: Option<Self>) -> Self {
        let p = pressure.unwrap_or(0.5).clamp(0., 1.);
        let mut r = width * (0.17 + 0.66 * p);
        if let Some(a) = previous {
            let travel = (x - a.x).hypot(y - a.y);
            // Rate limit by arc length, not packet count. Stationary pressure jitter
            // cannot create a blob or carve a notch on lift-off.
            let limit = travel * 0.45;
            r = r.clamp(a.r - limit, a.r + limit);
        }
        Self { x, y, r }
    }
    pub fn bridge(self, b: Self) -> Option<[(f64, f64); 4]> {
        let (dx, dy) = (b.x - self.x, b.y - self.y);
        let d = dx.hypot(dy);
        let dr = self.r - b.r;
        if d <= dr.abs() + 1e-8 {
            return None;
        }
        let t = dr / d;
        let h = (1. - t * t).sqrt();
        let offset = |a: Self, s: f64| {
            (
                a.x + a.r * (dx * t - dy * s) / d,
                a.y + a.r * (dy * t + dx * s) / d,
            )
        };
        Some([
            offset(self, -h),
            offset(b, -h),
            offset(b, h),
            offset(self, h),
        ])
    }
}
#[cfg(target_arch = "wasm32")]
mod web {
    use super::*;
    use std::{cell::RefCell, fmt::Write};
    thread_local! {static INPUT:RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};static OUTPUT:RefCell<String>=const{RefCell::new(String::new())};}
    #[no_mangle]
    pub extern "C" fn prepare(n: usize) -> *mut f64 {
        INPUT.with_borrow_mut(|v| {
            v.resize(3 * n, 0.);
            v.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn length() -> usize {
        OUTPUT.with_borrow(|s| s.len())
    }
    // Millipixel precision without repeated f64 formatting on the input path.
    fn num(out: &mut String, x: f64) {
        let raw = (x * 1000.).round() as i64;
        if raw < 0 {
            out.push('-')
        }
        let mut n = raw.unsigned_abs();
        let mut buf = [b'0'; 24];
        let mut i = buf.len();
        loop {
            i -= 1;
            buf[i] = b'0' + (n % 10) as u8;
            n /= 10;
            if i == 21 {
                i -= 1;
                buf[i] = b'.';
            }
            if n == 0 && i < 20 {
                break;
            }
        }
        out.push_str(std::str::from_utf8(&buf[i..]).unwrap());
    }
    fn pair(s: &mut String, cmd: char, x: f64, y: f64) {
        s.push(cmd);
        num(s, x);
        s.push(' ');
        num(s, y);
    }
    #[no_mangle]
    pub extern "C" fn render(width: f64) -> *const u8 {
        OUTPUT.with_borrow_mut(|s|{s.clear(); INPUT.with_borrow(|v|{
 let mut prev:Option<Disc>=None;
 for p in v.chunks_exact(3){
 let b=Disc::new(p[0],p[1],Some(p[2]),width,prev);
 let (x,y,r)=(b.x,b.y,b.r);
 if let Some(a)=prev {
 if let Some(q)=a.bridge(b){
 let [(u,v),(i,j),(k,l),(m,n)]=q;
 pair(s,'M',u,v);pair(s,'L',i,j);pair(s,'A',r,r);
 s.push_str(if r>a.r {" 0 1 1"}else{" 0 0 1"});pair(s,' ',k,l);
 pair(s,'L',m,n);pair(s,'A',a.r,a.r);
 s.push_str(if a.r>r {" 0 1 1"}else{" 0 0 1"});pair(s,' ',u,v);s.push('Z');
 }
 }else{write!(s,"M{:.3} {y:.3}a{r:.3} {r:.3} 0 1 1 {:.3} 0a{r:.3} {r:.3} 0 1 1 {:.3} 0Z",x-r,2.*r,-2.*r).unwrap();}
 prev=Some(b);
 }
 }); s.as_ptr()})
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn check(width: f64) {
        let mut last = None;
        for i in 0..=360 {
            let t = (i as f64).to_radians();
            let b = Disc::new(100. * t.cos(), 100. * t.sin(), None, width, last);
            if let Some(a) = last {
                for (x, y) in a.bridge(b).unwrap() {
                    assert!((x.hypot(y) - 100.).abs() <= width / 2. + 1e-6);
                    assert!(x.hypot(y) > 0.)
                }
            }
            last = Some(b);
        }
        for (x, y) in [
            (0., 0.),
            (30., 30.),
            (0., 30.),
            (30., 0.),
            (0., 30.),
            (0., 30.),
        ] {
            let a = last.unwrap();
            let b = Disc::new(x, y, None, width, last);
            if let Some([p, q, r, s]) = a.bridge(b) {
                let area = |p: (f64, f64), q: (f64, f64), r: (f64, f64)| {
                    (q.0 - p.0) * (r.1 - p.1) - (q.1 - p.1) * (r.0 - p.0)
                };
                assert!(area(p, q, r) > 0. && area(r, s, p) > 0.);
            }
            last = Some(b);
        }
    }
    #[test]
    fn thin() {
        check(1.)
    }
    #[test]
    fn medium() {
        check(16.)
    }
    #[test]
    fn thick() {
        check(128.)
    }
    #[test]
    fn pressure_jump() {
        let a = Disc::new(0., 0., Some(0.), 120., None);
        let b = Disc::new(1., 0., Some(1.), 120., Some(a));
        assert!(b.r > a.r && b.r - a.r < 0.46);
        assert!(a.bridge(b).is_some());
        assert!(a.bridge(a).is_none());
    }
}
