"use client";

import FlexCarousel from "@/components/ui/FlexCarousel";
import Image from "next/image";
import { GradientCard } from "@/components/ui/gradient-card";
import TenureRoadmap from "@/components/home/tenure-roadmap";
import { motion } from "framer-motion";

import ieeeLogo from "@/assets/images/footer/IEEE_logo2.png";

import {
  BrainCircuit,
  Globe,
  Smartphone,
  Code2,
  FlaskConical,
} from "lucide-react";

import ieeeDay from "@/assets/images/gallery/ieee_Day.jpeg";
import codezest from "@/assets/images/gallery/CodeZest (2).jpg";
import aiAgents from "@/assets/images/gallery/AI_Agents_workshop.jpeg";
import introMeet from "@/assets/images/gallery/Intro_Meet.jpeg";
import gsoc from "@/assets/images/gallery/GSoC (4).jpg";
import industryVisit from "@/assets/images/gallery/IndustrialV.jpg";
import web3 from "@/assets/images/gallery/Web3.jpg";
import pythonWorkshop from "@/assets/images/gallery/PythonWS.jpg";
import socialVisit from "@/assets/images/gallery/Social_Visit.jpeg";
import researchSession from "@/assets/images/gallery/Research_Session.jpeg";

const galleryItems = [
  { src: ieeeDay, label: "IEEE Day 2025" },
  { src: codezest, label: "CodeZest" },
  { src: aiAgents, label: "AI Agents workshop" },
  { src: introMeet, label: "Intromeet" },
  { src: gsoc, label: "GSOC Seminar" },
  { src: industryVisit, label: "Industry Visit" },
  { src: web3, label: "Web 3.0 Seminar" },
  { src: pythonWorkshop, label: "Python Workshop" },
  { src: socialVisit, label: "Social Visit" },
  { src: researchSession, label: "Research Session" },
];

const domains = [
  {
    title: "AI - ML",
    description: "Build intelligent systems and explore real-world AI applications.",
    icon: BrainCircuit,
    points: ["Machine Learning", "Neural Networks", "AI Projects"],
  },
  {
    title: "Web Dev",
    description: "Create modern, interactive websites and real-world web projects.",
    icon: Globe,
    points: ["Frontend", "JavaScript", "React & UI"],
  },
  {
    title: "App Dev",
    description: "Design and develop applications that solve real-world problems.",
    icon: Smartphone,
    points: ["Android Apps", "Flutter", "App Projects"],
  },
  {
    title: "Coding Club",
    description: "Sharpen your problem-solving skills through competitive programming.",
    icon: Code2,
    points: ["DSA", "LeetCode", "Codeforces"],
  },
  {
    title: "Research",
    description: "Explore emerging technologies and turn ideas into meaningful research.",
    icon: FlaskConical,
    points: ["R&D", "Innovation", "Technical Research"],
  },
];

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="relative min-h-[70vh] md:min-h-[78vh] flex items-center py-16 md:py-24 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/4 left-1/4 h-72 w-72 md:h-96 md:w-96 rounded-full bg-primary/15 blur-[100px]" />
          <div className="absolute bottom-1/4 right-1/4 h-64 w-64 md:h-80 md:w-80 rounded-full bg-secondary/10 blur-[100px]" />
        </div>

        <div className="container mx-auto px-4 relative z-10">
          <div className="text-center space-y-5 md:space-y-7 max-w-3xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="mx-auto h-16 w-16 md:h-20 md:w-20 rounded-2xl bg-card/70 border border-border/60 p-2 shadow-lg"
            >
              <Image
                src={ieeeLogo}
                alt="IEEE Student Branch VIT Pune"
                width={80}
                height={80}
                className="h-full w-full object-contain"
                priority
              />
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.05 }}
              className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight"
            >
              <span className="text-primary">IEEE</span>{" "}
              <span className="text-foreground">SB VIT Pune</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12 }}
              className="text-sm sm:text-base md:text-lg font-semibold text-muted-foreground px-2"
            >
              Institute of Electrical and Electronics Engineers
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.18 }}
              className="text-base md:text-xl text-foreground/80 leading-relaxed max-w-xl mx-auto"
            >
              Advancing technology for the benefit of humanity.
            </motion.p>
          </div>
        </div>
      </section>

      <TenureRoadmap />

      {/* About IEEE */}
      <section className="py-14 md:py-20 border-t border-border/50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-8 md:mb-12">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-3">
              Why <span className="text-primary">IEEE</span>
            </h2>
            <p className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto px-2">
              Learn about the global organization and our student branch at VIT Pune.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
            <div className="p-5 md:p-6 rounded-2xl border border-border/70 bg-card/60 space-y-4 transition-transform hover:-translate-y-0.5">
              <h3 className="text-lg md:text-xl font-semibold text-foreground">
                Institute of Electrical and Electronics Engineers
              </h3>
              <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                IEEE is the world&apos;s largest technical professional organization, dedicated to advancing technology for the benefit of humanity. It develops global industry standards, publishes research, and hosts conferences worldwide.
              </p>
              <div className="flex justify-end">
                <Image src={ieeeLogo} alt="IEEE logo" width={72} height={72} className="h-14 w-14 md:h-16 md:w-16 object-contain opacity-90" />
              </div>
            </div>
            <div className="p-5 md:p-6 rounded-2xl border border-border/70 bg-card/60 space-y-4 transition-transform hover:-translate-y-0.5">
              <h3 className="text-lg md:text-xl font-semibold text-foreground">
                VIT Pune IEEE Student Branch
              </h3>
              <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                IEEE Student Branch VIT Pune is the first IEEE division on campus and one of the college&apos;s oldest clubs, celebrating 27 years of legacy in 2026. We bring deep experience, a large community, and a strong track record of impact.
              </p>
              <div className="flex justify-end">
                <Image src={ieeeLogo} alt="IEEE Student Branch" width={72} height={72} className="h-14 w-14 md:h-16 md:w-16 object-contain opacity-90" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Domains */}
      <section className="py-14 md:py-20 border-t border-border/50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-8 md:mb-12">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-3">
              Our <span className="text-primary">Domains</span>
            </h2>
            <p className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto">
              A few of the technical areas we actively explore and build in.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            {domains.map((domain) => (
              <GradientCard
                key={domain.title}
                title={domain.title}
                description={domain.description}
                icon={domain.icon}
                points={domain.points}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Gallery */}
      <section className="py-14 md:py-20 border-t border-border/50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-8 md:mb-12">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-3">Gallery</h2>
            <p className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto">
              Moments from our workshops, talks, and community events.
            </p>
          </div>
          <div className="h-[280px] sm:h-[360px] md:h-[420px] -mx-2 sm:mx-0">
            <FlexCarousel
              items={galleryItems.map((item) => ({
                src: item.src.src,
                alt: item.label,
                title: item.label,
              }))}
              preset="liquid"
              intro="rise"
              cardHeight={0.8}
              gap={12}
              radius={18}
              captions={true}
              focusOnClick={true}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
