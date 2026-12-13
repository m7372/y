package com.alameeere.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.content.Intent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackGroup;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.Tracks;
import androidx.media3.common.VideoSize;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Locale;
import org.json.JSONObject;

/** مشغل خفيف (ExoPlayer بفك ترميز العتاد) للقنوات والحلقات، يعمل بالريموت، مع الجودة الفعلية واختيارها. */
public class PlayerActivity extends Activity {
    private ExoPlayer player;private PlayerView view;private TextView qualityLabel,titleView;private LinearLayout topBar;
    private String key;private boolean live,canZap,usedAlt;private String alt="";private int retries=0;private final Handler h=new Handler(Looper.getMainLooper());
    private final Runnable saver=new Runnable(){public void run(){savePos();h.postDelayed(this,5000);}};

    private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}

    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle b){
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        JSONObject d;try{d=new JSONObject(getIntent().getStringExtra("data"));}catch(Exception e){finish();return;}
        String url=d.optString("url"),ref=d.optString("referer",""),title=d.optString("title",""),server=d.optString("server","");
        key="pos_"+d.optString("epid",url);live=d.optBoolean("live",!d.has("epid"));canZap=d.optBoolean("fallback",true);alt=d.optString("alt","");

        FrameLayout root=new FrameLayout(this);root.setBackgroundColor(Color.BLACK);
        view=new PlayerView(this);view.setKeepContentOnPlayerReset(true);
        root.addView(view,new FrameLayout.LayoutParams(-1,-1));

        topBar=new LinearLayout(this);topBar.setOrientation(LinearLayout.HORIZONTAL);topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);topBar.setPadding(dp(14),dp(10),dp(14),dp(10));topBar.setBackgroundColor(Color.argb(150,0,0,0));
        LinearLayout texts=new LinearLayout(this);texts.setOrientation(LinearLayout.VERTICAL);
        titleView=new TextView(this);titleView.setText(title);titleView.setTextColor(Color.WHITE);titleView.setTextSize(16);titleView.setTypeface(Typeface.DEFAULT,Typeface.BOLD);titleView.setSingleLine(true);
        qualityLabel=new TextView(this);qualityLabel.setText(server+" • جارٍ تحديد الجودة…");qualityLabel.setTextColor(Color.rgb(234,179,8));qualityLabel.setTextSize(13);
        texts.addView(titleView);texts.addView(qualityLabel);
        topBar.addView(texts,new LinearLayout.LayoutParams(0,-2,1));
        TextView qBtn=new TextView(this);qBtn.setText("⚙ الجودة");qBtn.setTextColor(Color.WHITE);qBtn.setTextSize(15);qBtn.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        qBtn.setPadding(dp(14),dp(8),dp(14),dp(8));qBtn.setBackgroundColor(Color.argb(90,234,179,8));qBtn.setFocusable(true);qBtn.setClickable(true);
        qBtn.setOnClickListener(v->chooseQuality());
        topBar.addView(qBtn);
        root.addView(topBar,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
        setContentView(root);

        HashMap<String,String> headers=new HashMap<>();
        if(!ref.isEmpty()){headers.put("Referer",ref);String o=ref.endsWith("/")?ref.substring(0,ref.length()-1):ref;headers.put("Origin",o);}
        DefaultHttpDataSource.Factory http=new DefaultHttpDataSource.Factory().setUserAgent(KrmziResolver.UA).setAllowCrossProtocolRedirects(true).setConnectTimeoutMs(15000).setReadTimeoutMs(20000).setDefaultRequestProperties(headers);
        String ua=d.optString("ua","");if(!ua.isEmpty())http.setUserAgent(ua);
        // ذاكرة مؤقتة صغيرة وفك ترميز بالعتاد مع بديل: مناسب للرسيفرات الضعيفة
        DefaultLoadControl lc=new DefaultLoadControl.Builder().setBufferDurationsMs(12000,30000,1500,3000).build();
        DefaultRenderersFactory rf=new DefaultRenderersFactory(this).setEnableDecoderFallback(true);
        player=new ExoPlayer.Builder(this,rf).setLoadControl(lc).setMediaSourceFactory(new DefaultMediaSourceFactory(this).setDataSourceFactory(http)).build();
        view.setPlayer(player);
        view.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener)vis->topBar.setVisibility(vis));
        MediaItem.Builder mi=new MediaItem.Builder().setUri(Uri.parse(url));
        if("hls".equals(d.optString("type"))||url.contains(".m3u8"))mi.setMimeType(MimeTypes.APPLICATION_M3U8);
        player.setMediaItem(mi.build());
        long pos=prefs().getLong(key,0);
        if(!live&&pos>10000){player.seekTo(pos);Toast.makeText(this,"متابعة من حيث توقفت",Toast.LENGTH_SHORT).show();}
        player.addListener(new Player.Listener(){
            @Override public void onVideoSizeChanged(VideoSize s){updateLabel();}
            @Override public void onTracksChanged(Tracks t){updateLabel();}
            @Override public void onPlaybackStateChanged(int st){if(st==Player.STATE_ENDED)prefs().edit().remove(key).apply();}
            @Override public void onPlayerError(PlaybackException e){
                if(isFinishing())return;
                if(!alt.isEmpty()&&!usedAlt){usedAlt=true;MediaItem.Builder m2=new MediaItem.Builder().setUri(Uri.parse(alt));if(alt.contains(".m3u8"))m2.setMimeType(MimeTypes.APPLICATION_M3U8);player.setMediaItem(m2.build());player.prepare();player.play();return;}
                if(e.errorCode==PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW){player.seekToDefaultPosition();player.prepare();return;}
                if(live&&retries<1){retries++;h.postDelayed(()->{if(player!=null){player.prepare();player.play();}},1200);return;}
                AlertDialog.Builder ab=new AlertDialog.Builder(PlayerActivity.this).setTitle("تعذر تشغيل هذا البث").setMessage("جرّب إعادة المحاولة، أو شغّله بالمشغل البديل داخل الصفحة، أو اختر سيرفرًا آخر.\n("+e.getErrorCodeName()+")")
                    .setPositiveButton("إعادة المحاولة",(dd,w)->{player.prepare();player.play();})
                    
                    .setNegativeButton("رجوع",(dd,w)->finish());
                if(canZap)ab.setNeutralButton("المشغل البديل",(dd,w)->{setResult(RES_FALLBACK);finish();});
                ab.show();
            }
        });
        player.prepare();player.setPlayWhenReady(true);
        h.postDelayed(saver,5000);
    }

    static final int RES_FALLBACK=2,RES_NEXT=3,RES_PREV=4;
    private boolean liveNow(){return player!=null&&(player.isCurrentMediaItemLive()||(live&&!player.isCurrentMediaItemSeekable()));}
    private void zap(int res){if(!canZap)return;setResult(res);finish();}
    private void seekBy(long ms){if(player==null||!player.isCurrentMediaItemSeekable())return;long p=Math.max(0,player.getCurrentPosition()+ms);player.seekTo(p);
        Toast.makeText(this,(ms>0?"⏩ +":"⏪ ")+(ms/1000)+" ث",Toast.LENGTH_SHORT).show();}

    /** أزرار الريموت: القنوات ± للتنقل، الأسهم للتقديم، القائمة للجودة */
    @Override public boolean dispatchKeyEvent(KeyEvent e){
        int k=e.getKeyCode();boolean down=e.getAction()==KeyEvent.ACTION_DOWN;boolean ctl=view!=null&&view.isControllerFullyVisible();
        switch(k){
            case KeyEvent.KEYCODE_CHANNEL_UP: case KeyEvent.KEYCODE_PAGE_UP: if(down&&e.getRepeatCount()==0)zap(RES_NEXT);return true;
            case KeyEvent.KEYCODE_CHANNEL_DOWN: case KeyEvent.KEYCODE_PAGE_DOWN: if(down&&e.getRepeatCount()==0)zap(RES_PREV);return true;
            case KeyEvent.KEYCODE_MENU: case KeyEvent.KEYCODE_PROG_YELLOW: case KeyEvent.KEYCODE_INFO: if(down&&e.getRepeatCount()==0)chooseQuality();return true;
            case KeyEvent.KEYCODE_DPAD_UP: if(!ctl&&canZap&&liveNow()){if(down&&e.getRepeatCount()==0)zap(RES_NEXT);return true;}break;
            case KeyEvent.KEYCODE_DPAD_DOWN: if(!ctl&&canZap&&liveNow()){if(down&&e.getRepeatCount()==0)zap(RES_PREV);return true;}break;
            case KeyEvent.KEYCODE_DPAD_LEFT: case KeyEvent.KEYCODE_MEDIA_REWIND: if(!ctl&&!liveNow()){if(down)seekBy(-10000);return true;}break;
            case KeyEvent.KEYCODE_DPAD_RIGHT: case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: if(!ctl&&!liveNow()){if(down)seekBy(10000);return true;}break;
            case KeyEvent.KEYCODE_BACK: if(ctl){if(!down)view.hideController();return true;}break;
            default: break;
        }
        return super.dispatchKeyEvent(e);
    }

    private SharedPreferences prefs(){return getSharedPreferences("player",MODE_PRIVATE);}
    private void savePos(){if(player==null)return;long p=player.getCurrentPosition(),dur=player.getDuration();if(p>10000&&(dur<=0||dur-p>60000))prefs().edit().putLong(key,p).apply();}

    static String qualityName(int w,int h){
        int s=Math.min(w,h)>0&&w>0?Math.min(w,h):h;
        if(s>=2000)return "4K";if(s>=1000)return "FHD";if(s>=700)return "HD";return "SD";
    }
    private void updateLabel(){
        if(player==null)return;
        VideoSize vs=player.getVideoSize();Format f=player.getVideoFormat();
        StringBuilder sb=new StringBuilder();
        if(vs.width>0&&vs.height>0){int h=Math.min(vs.width,vs.height)==vs.height?vs.height:Math.min(vs.width,vs.height);sb.append("الجودة الفعلية: ").append(vs.height).append("p ").append(qualityName(vs.width,vs.height)).append(" • ").append(vs.width).append("×").append(vs.height);}
        else sb.append("جارٍ تحديد الجودة…");
        if(f!=null&&f.bitrate>0)sb.append(" • ").append(String.format(Locale.US,"%.1f",f.bitrate/1_000_000f)).append(" Mbps");
        if(f!=null&&f.frameRate>0)sb.append(" • ").append(Math.round(f.frameRate)).append("fps");
        if(player.getTrackSelectionParameters().overrides.isEmpty())sb.append(" (تلقائي)");
        qualityLabel.setText(sb.toString());
    }

    private void chooseQuality(){
        if(player==null)return;
        ArrayList<String> labels=new ArrayList<>();ArrayList<TrackSelectionOverride> ovs=new ArrayList<>();
        labels.add("تلقائي (حسب سرعة الإنترنت)");ovs.add(null);
        for(Tracks.Group g:player.getCurrentTracks().getGroups()){
            if(g.getType()!=C.TRACK_TYPE_VIDEO)continue;TrackGroup tg=g.getMediaTrackGroup();
            for(int i=0;i<tg.length;i++){
                if(!g.isTrackSupported(i))continue;Format f=tg.getFormat(i);
                String l=(f.height>0?f.height+"p "+qualityName(f.width,f.height):"مسار "+(i+1))+(f.width>0?"  •  "+f.width+"×"+f.height:"")+(f.bitrate>0?"  •  "+String.format(Locale.US,"%.1f",f.bitrate/1_000_000f)+" Mbps":"")+(g.isTrackSelected(i)?"  ✓":"");
                labels.add(l);ovs.add(new TrackSelectionOverride(tg,i));
            }
        }
        if(labels.size()<=2){Toast.makeText(this,labels.size()==2?"هذا السيرفر يوفّر جودة واحدة فقط: "+labels.get(1).replace("  ✓",""):"لم تتحدد الجودات بعد، انتظر بدء التشغيل.",Toast.LENGTH_LONG).show();return;}
        new AlertDialog.Builder(this).setTitle("اختر الجودة").setItems(labels.toArray(new String[0]),(d,w)->{
            TrackSelectionOverride o=ovs.get(w);
            if(o==null)player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon().clearOverridesOfType(C.TRACK_TYPE_VIDEO).build());
            else player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon().setOverrideForType(o).build());
            h.postDelayed(this::updateLabel,300);
        }).show();
    }

    @Override protected void onPause(){super.onPause();savePos();if(player!=null)player.pause();}
    @Override protected void onDestroy(){h.removeCallbacksAndMessages(null);savePos();if(player!=null){player.release();player=null;}super.onDestroy();}
}
