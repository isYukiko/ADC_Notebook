using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
public static class DrawingClipboard {
  [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr owner);
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint format);
  [DllImport("gdi32.dll")] static extern uint GetEnhMetaFileBits(IntPtr handle,uint count,[Out] byte[] bytes);
  public static byte[] Read() {
    if(!OpenClipboard(IntPtr.Zero))return null;
    try {
      IntPtr handle=GetClipboardData(14);
      if(handle==IntPtr.Zero)return null;
      uint size=GetEnhMetaFileBits(handle,0,null);
      if(size<88||size>33554432)return null;
      byte[] bytes=new byte[size];
      return GetEnhMetaFileBits(handle,size,bytes)==size ? bytes : null;
    } finally {CloseClipboard();}
  }

  // Keep native EMF decoding outside Electron. Send only the original and PNG to the parent.
  public static int Main() {
    try {
      byte[] emf=Read();
      if(emf==null)return 1;
      using(var stream=new MemoryStream(emf,false))
      using(var image=new Metafile(stream)) {
        int w=image.Width,h=image.Height;
        if(w<1||h<1||w>50000||h>50000)return 2;
        double scale=Math.Min(3.0,Math.Min(6144.0/Math.Max(w,h),Math.Sqrt(16000000.0/((double)w*h))));
        using(var bitmap=new Bitmap(Math.Max(1,(int)Math.Round(w*scale)),Math.Max(1,(int)Math.Round(h*scale))))
        using(var png=new MemoryStream()) {
          using(var g=Graphics.FromImage(bitmap)){
            g.SmoothingMode=SmoothingMode.HighQuality;
            g.InterpolationMode=InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode=PixelOffsetMode.HighQuality;
            g.CompositingQuality=CompositingQuality.HighQuality;
            g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            g.Clear(Color.White);
            g.DrawImage(image,0,0,bitmap.Width,bitmap.Height);
          }
          bitmap.Save(png,ImageFormat.Png);
          if(png.Length>33554432)return 3;
          using(var writer=new BinaryWriter(Console.OpenStandardOutput())){
            writer.Write(emf.Length);
            writer.Write(emf);
            writer.Write(png.GetBuffer(),0,(int)png.Length);
          }
        }
      }
      return 0;
    }catch(Exception){return 4;}
  }
}
