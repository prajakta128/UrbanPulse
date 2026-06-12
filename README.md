# 🚦 UrbanPulse

### Intelligent Urban Traffic Management System using Federated Learning & Blockchain

<p align="center">

![Python](https://img.shields.io/badge/Python-3.10+-blue)
![Flask](https://img.shields.io/badge/Flask-Backend-black)
![Machine Learning](https://img.shields.io/badge/Machine-Learning-green)
![Federated Learning](https://img.shields.io/badge/Federated-Learning-orange)
![Blockchain](https://img.shields.io/badge/Blockchain-Aptos-purple)
![Status](https://img.shields.io/badge/Status-Active-success)
![License](https://img.shields.io/badge/License-MIT-brightgreen)

</p>


---

## 🌍 Overview

UrbanPulse is an AI-powered Smart City Traffic Management System designed to reduce traffic congestion, improve emergency response efficiency, and optimize signal operations through Federated Learning and Blockchain Technology.

The platform enables multiple traffic intersections to collaboratively learn traffic patterns without sharing raw traffic data, ensuring both privacy and scalability. Every critical action within the system is verified and logged on the blockchain, creating a transparent and tamper-proof audit trail.

UrbanPulse combines Machine Learning, Distributed Systems, Real-Time Analytics, and Blockchain Security to build a next-generation intelligent transportation infrastructure.

---

## 🎯 Problem Statement

Urban traffic congestion is one of the biggest challenges faced by modern cities.

Traditional traffic management systems suffer from:

* Fixed traffic signal timings
* Inefficient congestion handling
* Centralized data storage
* Privacy concerns
* Lack of transparency
* Delayed emergency vehicle movement
* Poor adaptability to changing traffic conditions

These limitations lead to:

* Increased travel times
* Fuel wastage
* Environmental pollution
* Economic losses
* Delayed emergency services

UrbanPulse addresses these challenges through AI-driven adaptive traffic optimization.

---

## 💡 Solution

UrbanPulse creates a distributed network of intelligent traffic intersections.

Each traffic signal:

* Collects local traffic information
* Trains a local machine learning model
* Shares only model updates
* Participates in Federated Learning
* Receives an improved global model
* Dynamically adjusts signal timings

The blockchain layer records every important operation, ensuring accountability, transparency, and trust.

---

# ✨ Key Features

## 🧠 Federated Learning Engine

UrbanPulse uses Federated Learning to enable collaborative AI training without exposing sensitive traffic data.

### Features

* Distributed model training
* Local learning at signal nodes
* Privacy-preserving architecture
* FedAvg aggregation strategy
* Ridge Regression based prediction
* Polynomial feature engineering

### Benefits

* Better scalability
* Improved privacy
* Reduced communication overhead
* Distributed intelligence

---

## 🚦 Smart Signal Optimization

Traffic lights dynamically adjust green signal duration based on real-time traffic conditions.

### Capabilities

* Adaptive green light timing
* Congestion-aware optimization
* Dynamic traffic prioritization
* Signal synchronization
* Continuous learning and improvement

### Benefits

* Reduced waiting time
* Faster traffic flow
* Better road utilization
* Reduced fuel consumption

---

## ⛓️ Blockchain Integration

Every critical system event is recorded on the Aptos Blockchain.

### Logged Events

* Model updates
* Signal timing changes
* Emergency corridor activation
* Administrative actions
* System parameter modifications

### Benefits

* Transparency
* Immutability
* Auditability
* Trustworthiness
* Security

---

## 📊 Real-Time Monitoring Dashboard

The dashboard provides live insights into the entire traffic network.

### Dashboard Features

* Live traffic density monitoring
* Signal state visualization
* Green light duration tracking
* Federated learning statistics
* System health monitoring
* Blockchain activity tracking

---

## 🔐 Secure Administration

UrbanPulse includes a secure administrative control panel.

### Features

* Token-based authentication
* Session management
* Access control
* Secure parameter modification
* Manual signal overrides
* Emergency route activation

---

## 🚑 Emergency Corridor Management

Emergency services require immediate road access.

UrbanPulse can automatically create traffic corridors for:

* Ambulances
* Fire brigades
* Police vehicles
* Disaster response teams

### Benefits

* Faster emergency response
* Reduced life-threatening delays
* Improved public safety

---

# 🏗️ System Architecture

```text
                         UrbanPulse Platform

 ┌─────────────────────────────────────────────────────────────┐
 │                        Dashboard                             │
 └─────────────────────────────────────────────────────────────┘
                              │
                              ▼

 ┌─────────────────────────────────────────────────────────────┐
 │                  Coordinator Server                          │
 │             (Federated Learning Aggregator)                  │
 └─────────────────────────────────────────────────────────────┘
                              │
      ┌─────────────┬─────────────┬─────────────┐
      ▼             ▼             ▼

 ┌────────┐    ┌────────┐    ┌────────┐
 │Agent 1 │    │Agent 2 │    │Agent 3 │
 └────────┘    └────────┘    └────────┘

 ┌────────┐    ┌────────┐    ┌────────┐
 │Agent 4 │    │Agent 5 │    │Agent 6 │
 └────────┘    └────────┘    └────────┘

      └──────── Federated Learning ────────┘
                              │
                              ▼

 ┌─────────────────────────────────────────────────────────────┐
 │                    Aptos Blockchain                          │
 └─────────────────────────────────────────────────────────────┘

                              │
                              ▼

                  Immutable Transaction Logs
```

---

# 🔄 Workflow

### Step 1

Traffic signal agents collect local traffic information.

### Step 2

Machine learning models are trained locally.

### Step 3

Model parameters are sent to the coordinator.

### Step 4

The coordinator performs Federated Averaging (FedAvg).

### Step 5

An improved global model is generated.

### Step 6

The global model is distributed back to all agents.

### Step 7

Traffic signals optimize timings based on predictions.

### Step 8

Critical actions are logged to blockchain.

---

# 🛠️ Technology Stack

## Backend

* Python
* Flask
* NumPy
* SQLite
* Scikit-Learn

## Machine Learning

* Ridge Regression
* Polynomial Features
* Federated Learning
* FedAvg Aggregation

## Blockchain

* Aptos Blockchain
* Aptos Python SDK

## Frontend

* HTML5
* CSS3
* JavaScript

## DevOps

* Docker
* Docker Compose
* GitHub

---

# 📂 Project Structure

```bash
UrbanPulse
│
├── backend
│   ├── main.py
│   ├── agent.py
│   ├── run_all.py
│   ├── blockchain
│   ├── federated
│   ├── tests
│   └── data
│
├── frontend
│   ├── index.html
│   ├── style.css
│   └── js
│
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── README.md
```

---

# 🚀 Installation

## Clone Repository

```bash
git clone https://github.com/prajakta128/UrbanPulse.git
```

## Move to Project Directory

```bash
cd UrbanPulse
```

## Install Dependencies

```bash
pip install -r backend/requirements.txt
```

## Run Project

```bash
python backend/run_all.py
```

---

# 🌐 Access Dashboard

```text
http://localhost:5000/dashboard
```

---

# 🧪 Testing

Run all tests:

```bash
pytest backend/tests/
```

Generate coverage report:

```bash
pytest --cov=. --cov-report=html
```

---

# 📈 Performance Highlights

✅ Real-Time Traffic Optimization

✅ Distributed AI Learning

✅ Blockchain-Based Verification

✅ Multi-Agent Architecture

✅ Privacy-Preserving Data Sharing

✅ Scalable Smart City Infrastructure

---

# 🌱 Future Enhancements

* Computer Vision Based Traffic Detection
* Traffic Camera Integration
* IoT Sensor Support
* Multi-City Federated Networks
* Mobile Application
* Kubernetes Deployment
* Cloud Native Infrastructure
* Deep Learning Traffic Forecasting
* Smart Parking Integration

---



# 🚦 UrbanPulse

### Making Cities Smarter, Safer, and More Efficient Through AI, Federated Learning, and Blockchain Technology.
