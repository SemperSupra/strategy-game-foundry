package main
import("testing";"math")
func TestPrincipalNoDeadband(t *testing.T){
 for _,d:=range []float64{-1e-300,-1e-18,-1e-12,-0.052359877559829376,0,0.052359877559829376,1e-12,1e-18,1e-300,math.Nextafter(math.Pi,0),math.Nextafter(-math.Pi,0)}{
  if arcadePrincipal(d)!=d{t.Fatalf("principal identity changed %g",d)}
  if d!=0&&signed(arcadePrincipal(d))!=signed(d){t.Fatal("nonzero steering lost")}
 }
 for _,d:=range []float64{math.Pi,-math.Pi,3*math.Pi,-3*math.Pi,100,-100,1e12,-1e12}{if arcadePrincipal(d)!=math.Atan2(math.Sin(d),math.Cos(d)){t.Fatal("nonprincipal fallback changed")}}
 // Historical Dreadnought approach to a zero heading with unlimited available energy.
 s:=startShip("dreadnought");target:=0.0
 for i:=0;i<30;i++{s=flight(s,"arcade","dreadnought",Controls{TargetRotation:&target})}
 if s.Rotation!=0{t.Fatalf("heading residual %g",s.Rotation)}
 s=flight(s,"arcade","dreadnought",Controls{TargetRotation:&target});if s.Steer!=0{t.Fatalf("spurious steering %d",s.Steer)}
 s.Rotation=6.938893903907228e-18;s=flight(s,"arcade","dreadnought",Controls{TargetRotation:&target});if s.Steer!=-1||s.Rotation!=0{t.Fatal("genuine tiny heading must still command steering")}
 t.Log("principal identity and nonprincipal fallback; no deadband; 30-step convergence and tiny nonzero target correction PASS")
}
