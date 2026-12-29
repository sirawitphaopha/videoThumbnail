# ถาม Windows (DXGI) ว่าเครื่องนี้มีการ์ดจออะไรบ้าง และตัวไหนที่จัดว่าแรงที่สุด · ใช้ใน check-gpu-live.mjs (BUGS ข้อ 1390.5)
# ผลเป็น JSON { best: "รหัสการ์ดฐานสิบหก", cards: [{ name, id, screens }] }
Add-Type -TypeDefinition @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Dxgi {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct Card {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=128)] public string Name;
    public uint Vendor, Device, Sub, Rev; public UIntPtr Vram, Sys, Shared; public uint Lo; public int Hi; public uint Flags; }
  [DllImport("dxgi.dll")] static extern int CreateDXGIFactory1(ref Guid id, out IntPtr factory);
  delegate int Enum(IntPtr self, uint i, out IntPtr item);
  delegate int EnumBest(IntPtr self, uint i, int pref, ref Guid id, out IntPtr item);
  delegate int Desc(IntPtr self, out Card card);
  static T Call<T>(IntPtr o, int slot) {
    return (T)(object)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(Marshal.ReadIntPtr(o), slot * IntPtr.Size), typeof(T)); }
  static Card Read(IntPtr a) { Card c; Call<Desc>(a, 10)(a, out c); return c; }
  static IntPtr Factory(string id) { var g = new Guid(id); IntPtr f; Marshal.ThrowExceptionForHR(CreateDXGIFactory1(ref g, out f)); return f; }
  public static List<string[]> Cards() {
    var r = new List<string[]>(); var f = Factory("770aae78-f26f-4dba-a829-253c83d1b387"); IntPtr a, o;
    for (uint i = 0; Call<Enum>(f, 12)(f, i, out a) == 0; i++) {
      var c = Read(a); uint n = 0; while (Call<Enum>(a, 7)(a, n, out o) == 0) n++;
      if ((c.Flags & 2) == 0) r.Add(new[] { c.Name, c.Device.ToString("x8"), n.ToString() }); }
    return r; }
  public static string Best() {
    var f = Factory("c1b6694f-ff09-44a9-b03c-77900a0a1d17"); var g = new Guid("29038f61-3839-4626-91fd-086879011a05"); IntPtr a;
    Marshal.ThrowExceptionForHR(Call<EnumBest>(f, 29)(f, 0, 2, ref g, out a)); return Read(a).Device.ToString("x8"); }
}
"@
$cards = @([Dxgi]::Cards() | ForEach-Object { @{ name = $_[0]; id = $_[1]; screens = [int]$_[2] } })
@{ best = [Dxgi]::Best(); cards = $cards } | ConvertTo-Json -Compress -Depth 4
