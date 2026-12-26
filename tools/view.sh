#!/bin/sh
# tools/view.sh OUTPREFIX id [w h]  – four studio angles
I=$2; W=${3:-1000}; H=${4:-560}; node tools/shots.mjs "http://localhost:5199/glb.html" $1 "[{\"n\":\"$I-f\",\"js\":\"shot('$I',.72,1.05,7.2,.55,28)\"},{\"n\":\"$I-s\",\"js\":\"shot('$I',1.57,.9,7.6,.6,28)\"},{\"n\":\"$I-r\",\"js\":\"shot('$I',2.5,1.5,7.2,.55,28)\"},{\"n\":\"$I-n\",\"js\":\"shot('$I',.35,.8,3.9,.5,30)\"}]" $W $H
