package com.alameeere.tv;

import android.app.Application;
import java.io.InputStream;
import java.net.Socket;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.concurrent.ConcurrentHashMap;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * أندرويد 6 (رسيفرات بي اوت كيو) لا يعرف شهادات Let's Encrypt الجديدة (ISRG Root X1/X2)،
 * فتفشل مواقع مثل بروكسي y على workers.dev. نضيف الشهادتين لكل اتصالات التطبيق.
 */
public class TvApp extends Application {
    static SSLContext ssl;
    static X509TrustManager trust;
    /** مواقع تحققنا من شهاداتها بالشهادات المضافة، لقبولها داخل WebView */
    static final ConcurrentHashMap<String,Boolean> verifiedHosts=new ConcurrentHashMap<>();

    @Override public void onCreate(){
        super.onCreate();
        try{
            TrustManagerFactory sys=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            sys.init((KeyStore)null);
            final X509TrustManager sysTm=(X509TrustManager)sys.getTrustManagers()[0];
            KeyStore ks=KeyStore.getInstance(KeyStore.getDefaultType());ks.load(null,null);
            CertificateFactory cf=CertificateFactory.getInstance("X.509");
            int[] raws={R.raw.isrg_x1,R.raw.isrg_x2};
            for(int i=0;i<raws.length;i++){try(InputStream in=getResources().openRawResource(raws[i])){ks.setCertificateEntry("isrg"+i,cf.generateCertificate(in));}}
            TrustManagerFactory extra=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());extra.init(ks);
            final X509TrustManager extraTm=(X509TrustManager)extra.getTrustManagers()[0];
            trust=new X509TrustManager(){
                public void checkClientTrusted(X509Certificate[] c,String a)throws java.security.cert.CertificateException{sysTm.checkClientTrusted(c,a);}
                public void checkServerTrusted(X509Certificate[] c,String a)throws java.security.cert.CertificateException{
                    try{sysTm.checkServerTrusted(c,a);}catch(java.security.cert.CertificateException e){extraTm.checkServerTrusted(c,a);}
                }
                public X509Certificate[] getAcceptedIssuers(){ArrayList<X509Certificate> l=new ArrayList<>(Arrays.asList(sysTm.getAcceptedIssuers()));l.addAll(Arrays.asList(extraTm.getAcceptedIssuers()));return l.toArray(new X509Certificate[0]);}
            };
            ssl=SSLContext.getInstance("TLS");ssl.init(null,new TrustManager[]{trust},null);
            HttpsURLConnection.setDefaultSSLSocketFactory(ssl.getSocketFactory());
        }catch(Exception ignored){}
    }

    /** يتحقق من شهادة موقع بالشهادات المضافة (يُستدعى خارج الواجهة) */
    static boolean verifyHost(String host){
        if(host==null||ssl==null)return false;
        Boolean c=verifiedHosts.get(host);if(c!=null)return c;
        boolean ok=false;
        try(Socket raw=new Socket()){
            raw.connect(new java.net.InetSocketAddress(host,443),8000);
            SSLSocket s=(SSLSocket)ssl.getSocketFactory().createSocket(raw,host,443,false);
            s.setSoTimeout(8000);s.startHandshake();
            ok=HttpsURLConnection.getDefaultHostnameVerifier().verify(host,s.getSession());
            s.close();
        }catch(Exception e){ok=false;}
        verifiedHosts.put(host,ok);return ok;
    }
}
