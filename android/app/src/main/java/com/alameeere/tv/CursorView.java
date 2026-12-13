package com.alameeere.tv;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.view.View;

/** مؤشر ماوس افتراضي يتحرك بأسهم الريموت (للمشغلات والصفحات داخل إطارات) */
public class CursorView extends View {
    float x,y;private final Paint fill=new Paint(Paint.ANTI_ALIAS_FLAG),stroke=new Paint(Paint.ANTI_ALIAS_FLAG);private final Path p=new Path();private final float s;
    public CursorView(Context c){
        super(c);s=c.getResources().getDisplayMetrics().density;
        fill.setColor(Color.WHITE);fill.setStyle(Paint.Style.FILL);
        stroke.setColor(Color.BLACK);stroke.setStyle(Paint.Style.STROKE);stroke.setStrokeWidth(2*s);stroke.setStrokeJoin(Paint.Join.ROUND);
        setFocusable(false);setClickable(false);
    }
    void moveTo(float nx,float ny){x=Math.max(0,Math.min(getWidth()-1,nx));y=Math.max(0,Math.min(getHeight()-1,ny));invalidate();}
    @Override protected void onDraw(Canvas c){
        float k=s*1.3f;p.reset();
        p.moveTo(x,y);p.lineTo(x,y+18*k);p.lineTo(x+4.5f*k,y+14*k);p.lineTo(x+8f*k,y+21*k);p.lineTo(x+11f*k,y+19.5f*k);p.lineTo(x+7.5f*k,y+12.8f*k);p.lineTo(x+13*k,y+12.8f*k);p.close();
        c.drawPath(p,fill);c.drawPath(p,stroke);
    }
}
